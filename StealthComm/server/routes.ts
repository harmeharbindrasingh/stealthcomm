import type { Express } from "express";
import { createServer, type Server } from "http";
import bcrypt from "bcrypt";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { 
  insertUserSchema, 
  loginSchema, 
  wsMessageSchema, 
  addContactSchema,
  createGroupSchema,
  renameGroupSchema,
  searchUsersSchema,
  addGroupMemberSchema,
  removeGroupMemberSchema,
  deleteGroupSchema,
  type WSMessage, 
  type User,
  type CreateGroup,
  type RenameGroup,
  type SearchUsers,
  type AddGroupMember,
  type RemoveGroupMember,
  type DeleteGroup
} from "@shared/schema";

export async function registerRoutes(app: Express): Promise<Server> {
  
  // Authentication middleware
  const requireAuth = async (req: any, res: any, next: any) => {
    const sessionId = req.headers.authorization?.replace('Bearer ', '');
    if (!sessionId) {
      return res.status(401).json({ error: 'No session token provided' });
    }
    
    const session = await storage.getSession(sessionId);
    if (!session) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }
    
    const user = await storage.getUser(session.userId);
    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }
    
    if (user.isBanned) {
      return res.status(403).json({ error: 'Account has been banned' });
    }
    
    req.user = user;
    req.session = session;
    next();
  };

  const requireAdmin = async (req: any, res: any, next: any) => {
    if (!req.user?.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    next();
  };

  // Rate limiting map (in production, use Redis or similar)
  const loginAttempts = new Map<string, { count: number; lastAttempt: number }>();
  
  const checkRateLimit = (identifier: string): boolean => {
    const now = Date.now();
    const attempts = loginAttempts.get(identifier);
    
    if (!attempts) {
      loginAttempts.set(identifier, { count: 1, lastAttempt: now });
      return true;
    }
    
    // Reset if 15 minutes have passed
    if (now - attempts.lastAttempt > 15 * 60 * 1000) {
      loginAttempts.set(identifier, { count: 1, lastAttempt: now });
      return true;
    }
    
    // Allow up to 5 attempts per 15 minutes
    if (attempts.count >= 5) {
      return false;
    }
    
    attempts.count++;
    attempts.lastAttempt = now;
    return true;
  };

  // User Registration
  app.post('/api/auth/register', async (req, res) => {
    try {
      const validatedData = insertUserSchema.parse(req.body);
      
      // Check if username already exists
      const existingUser = await storage.getUserByUsername(validatedData.username);
      if (existingUser) {
        return res.status(400).json({ error: 'Username already exists' });
      }
      
      // Check if email already exists
      const existingEmail = await storage.getUserByEmail(validatedData.email);
      if (existingEmail) {
        return res.status(400).json({ error: 'Email already exists' });
      }
      
      // Hash password
      const hashedPassword = await bcrypt.hash(validatedData.password, 10);
      
      // Create user
      const user = await storage.createUser({
        ...validatedData,
        password: hashedPassword,
      });
      
      // Create session
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
      const session = await storage.createSession(user.id, expiresAt);
      
      // Return user without password
      const { password, ...userWithoutPassword } = user;
      
      res.json({
        user: userWithoutPassword,
        sessionToken: session.id,
      });
    } catch (error: any) {
      if (error.issues) {
        return res.status(400).json({ error: 'Validation failed', details: error.issues });
      }
      // Handle database unique constraint errors
      if (error.code === '23505') { // PostgreSQL unique violation
        if (error.constraint?.includes('username')) {
          return res.status(400).json({ error: 'Username already exists' });
        }
        if (error.constraint?.includes('email')) {
          return res.status(400).json({ error: 'Email already exists' });
        }
      }
      console.error('Registration error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // User Login
  app.post('/api/auth/login', async (req, res) => {
    try {
      const validatedData = loginSchema.parse(req.body);
      const clientIp = req.ip || req.connection.remoteAddress || 'unknown';
      
      // Check rate limiting
      if (!checkRateLimit(`login:${clientIp}:${validatedData.username}`)) {
        return res.status(429).json({ error: 'Too many login attempts. Please try again in 15 minutes.' });
      }
      
      // Find user
      const user = await storage.getUserByUsername(validatedData.username);
      if (!user) {
        return res.status(401).json({ error: 'Invalid username or password' });
      }
      
      // Check if banned
      if (user.isBanned) {
        return res.status(403).json({ error: 'Account has been banned' });
      }
      
      // Verify password
      const validPassword = await bcrypt.compare(validatedData.password, user.password);
      if (!validPassword) {
        return res.status(401).json({ error: 'Invalid username or password' });
      }
      
      // Update last active
      await storage.updateUser(user.id, { lastActive: new Date() });
      
      // Create session
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
      const session = await storage.createSession(user.id, expiresAt);
      
      // Reset rate limiting on successful login
      loginAttempts.delete(`login:${clientIp}:${validatedData.username}`);
      
      // Return user without password
      const { password, ...userWithoutPassword } = user;
      
      res.json({
        user: userWithoutPassword,
        sessionToken: session.id,
      });
    } catch (error: any) {
      if (error.issues) {
        return res.status(400).json({ error: 'Validation failed', details: error.issues });
      }
      console.error('Login error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Logout
  app.post('/api/auth/logout', requireAuth, async (req: any, res) => {
    try {
      await storage.deleteSession(req.session.id);
      res.json({ message: 'Logged out successfully' });
    } catch (error) {
      console.error('Logout error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Get current user
  app.get('/api/auth/me', requireAuth, async (req: any, res) => {
    const { password, ...userWithoutPassword } = req.user;
    res.json({ user: userWithoutPassword });
  });

  // Search users by username
  app.get('/api/users/search', requireAuth, async (req: any, res) => {
    try {
      const query = req.query.q as string;
      if (!query || query.length < 2) {
        return res.status(400).json({ error: 'Query must be at least 2 characters' });
      }
      
      const users = await storage.searchUsersByUsername(query);
      const usersWithoutPasswords = users.map(({ password, email, ...user }) => user);
      
      res.json({ users: usersWithoutPasswords });
    } catch (error) {
      console.error('Search error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Contact management endpoints

  // Get user's contacts
  app.get('/api/contacts/list', requireAuth, async (req: any, res) => {
    try {
      const contacts = await storage.getContacts(req.user.id);
      const contactsWithoutPasswords = contacts.map(contact => ({
        ...contact,
        contactUser: {
          ...contact.contactUser,
          password: undefined,
          email: undefined,
        }
      }));
      
      res.json({ contacts: contactsWithoutPasswords });
    } catch (error) {
      console.error('Get contacts error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Add a new contact by username
  app.post('/api/contacts/add', requireAuth, async (req: any, res) => {
    try {
      const validatedData = addContactSchema.parse(req.body);
      
      // Find user by username
      const contactUser = await storage.getUserByUsername(validatedData.username);
      if (!contactUser) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      // Add contact relationship
      const contact = await storage.addContact(req.user.id, contactUser.id);
      
      // Return contact info without sensitive data
      const { password, email, ...contactWithoutSensitiveData } = contactUser;
      res.json({ 
        contact: {
          ...contact,
          contactUser: contactWithoutSensitiveData
        }
      });
    } catch (error: any) {
      console.error('Add contact error:', error);
      if (error.issues) {
        return res.status(400).json({ error: 'Validation failed', details: error.issues });
      }
      if (error.message === 'Contact relationship already exists') {
        return res.status(400).json({ error: 'User is already in your contacts' });
      }
      if (error.message === 'Cannot add yourself as a contact') {
        return res.status(400).json({ error: 'Cannot add yourself as a contact' });
      }
      if (error.message === 'Cannot add banned user as contact') {
        return res.status(400).json({ error: 'Cannot add banned user as contact' });
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Remove a contact
  app.delete('/api/contacts/remove/:contactId', requireAuth, async (req: any, res) => {
    try {
      const { contactId } = req.params;
      
      // Verify contact exists
      const contact = await storage.getContactByUsers(req.user.id, contactId);
      if (!contact) {
        return res.status(404).json({ error: 'Contact not found' });
      }
      
      await storage.removeContact(req.user.id, contactId);
      res.json({ message: 'Contact removed successfully' });
    } catch (error) {
      console.error('Remove contact error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // ==================== GROUP API ROUTES ====================
  
  // Create a new group
  app.post('/api/groups/create', requireAuth, async (req: any, res) => {
    try {
      const validatedData = createGroupSchema.parse(req.body);
      
      // Create the group with the authenticated user as creator
      const group = await storage.createGroup(validatedData, req.user.id);
      
      res.json({ group });
    } catch (error: any) {
      console.error('Create group error:', error);
      if (error.issues) {
        return res.status(400).json({ error: 'Validation failed', details: error.issues });
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Get user's groups
  app.get('/api/groups/list', requireAuth, async (req: any, res) => {
    try {
      const groups = await storage.getUserGroups(req.user.id);
      res.json({ groups });
    } catch (error) {
      console.error('Get groups error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Get group details
  app.get('/api/groups/:groupId', requireAuth, async (req: any, res) => {
    try {
      const { groupId } = req.params;
      
      // Check if user is a member of the group
      const isMember = await storage.isGroupMember(groupId, req.user.id);
      if (!isMember) {
        return res.status(403).json({ error: 'Access denied. You are not a member of this group.' });
      }
      
      const group = await storage.getGroup(groupId);
      if (!group) {
        return res.status(404).json({ error: 'Group not found' });
      }
      
      res.json({ group });
    } catch (error) {
      console.error('Get group error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Rename a group (only creator can rename)
  app.patch('/api/groups/:groupId/rename', requireAuth, async (req: any, res) => {
    try {
      const { groupId } = req.params;
      const validatedData = renameGroupSchema.parse({ groupId, ...req.body });
      
      const group = await storage.renameGroup(groupId, validatedData.name, req.user.id);
      if (!group) {
        return res.status(403).json({ error: 'Access denied. Only the group creator can rename the group.' });
      }
      
      res.json({ group });
    } catch (error: any) {
      console.error('Rename group error:', error);
      if (error.issues) {
        return res.status(400).json({ error: 'Validation failed', details: error.issues });
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Search users for group creation
  app.post('/api/users/search', requireAuth, async (req: any, res) => {
    try {
      const validatedData = searchUsersSchema.parse(req.body);
      
      // Exclude the current user from search results
      const users = await storage.searchUsers(
        validatedData.query, 
        validatedData.limit, 
        [req.user.id]
      );
      
      // Remove sensitive data
      const usersWithoutSensitiveData = users.map(({ password, email, ...user }) => user);
      
      res.json({ users: usersWithoutSensitiveData });
    } catch (error: any) {
      console.error('Search users error:', error);
      if (error.issues) {
        return res.status(400).json({ error: 'Validation failed', details: error.issues });
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Add member to group (creator only)
  app.post('/api/groups/:groupId/members', requireAuth, async (req: any, res) => {
    try {
      const { groupId } = req.params;
      if (!groupId) {
        return res.status(400).json({ error: 'Group ID is required' });
      }

      const validatedData = addGroupMemberSchema.parse(req.body);
      
      // Check if group exists and user is creator
      const group = await storage.getGroup(groupId);
      if (!group) {
        return res.status(404).json({ error: 'Group not found' });
      }
      if (group.creatorId !== req.user.id) {
        return res.status(403).json({ error: 'Access denied. Only group creator can add members.' });
      }
      
      // Check if target user exists and is not banned
      const targetUser = await storage.getUser(validatedData.userId);
      if (!targetUser) {
        return res.status(404).json({ error: 'User not found' });
      }
      if (targetUser.isBanned) {
        return res.status(400).json({ error: 'Cannot add banned user to group' });
      }
      
      const success = await storage.addGroupMember(groupId, validatedData.userId, req.user.id);
      if (!success) {
        return res.status(500).json({ error: 'Failed to add member' });
      }
      
      res.json({ message: 'Member added successfully' });
    } catch (error: any) {
      console.error('Add group member error:', error);
      if (error.issues) {
        return res.status(400).json({ error: 'Validation failed', details: error.issues });
      }
      // Handle database unique constraint violation
      if (error.code === '23505') {
        return res.status(409).json({ error: 'User is already a member of this group' });
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Remove member from group (creator only)
  app.delete('/api/groups/:groupId/members/:userId', requireAuth, async (req: any, res) => {
    try {
      const validatedData = removeGroupMemberSchema.parse(req.params);
      
      // Check if group exists and user is creator
      const group = await storage.getGroup(validatedData.groupId);
      if (!group) {
        return res.status(404).json({ error: 'Group not found' });
      }
      if (group.creatorId !== req.user.id) {
        return res.status(403).json({ error: 'Access denied. Only group creator can remove members.' });
      }
      
      // Check if trying to remove creator
      if (validatedData.userId === group.creatorId) {
        return res.status(400).json({ error: 'Cannot remove group creator' });
      }
      
      // Check if user is actually a member
      const isMember = await storage.isGroupMember(validatedData.groupId, validatedData.userId);
      if (!isMember) {
        return res.status(404).json({ error: 'User is not a member of this group' });
      }
      
      const success = await storage.removeGroupMember(validatedData.groupId, validatedData.userId, req.user.id);
      if (!success) {
        return res.status(500).json({ error: 'Failed to remove member' });
      }
      
      res.json({ message: 'Member removed successfully' });
    } catch (error: any) {
      console.error('Remove group member error:', error);
      if (error.issues) {
        return res.status(400).json({ error: 'Validation failed', details: error.issues });
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Delete group (creator only)
  app.delete('/api/groups/:groupId', requireAuth, async (req: any, res) => {
    try {
      const validatedData = deleteGroupSchema.parse(req.params);
      
      const success = await storage.deleteGroup(validatedData.groupId, req.user.id);
      if (!success) {
        // Check if group exists
        const group = await storage.getGroup(validatedData.groupId);
        if (!group) {
          return res.status(404).json({ error: 'Group not found' });
        }
        if (group.creatorId !== req.user.id) {
          return res.status(403).json({ error: 'Access denied. Only group creator can delete the group.' });
        }
        return res.status(500).json({ error: 'Failed to delete group' });
      }
      
      res.json({ message: 'Group deleted successfully' });
    } catch (error: any) {
      console.error('Delete group error:', error);
      if (error.issues) {
        return res.status(400).json({ error: 'Validation failed', details: error.issues });
      }
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Admin: Get all users
  app.get('/api/admin/users', requireAuth, requireAdmin, async (req: any, res) => {
    try {
      const users = await storage.getAllUsers();
      const usersWithoutPasswords = users.map(({ password, ...user }) => user);
      res.json({ users: usersWithoutPasswords });
    } catch (error) {
      console.error('Admin get users error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Admin: Ban/Unban user
  app.patch('/api/admin/users/:userId/ban', requireAuth, requireAdmin, async (req: any, res) => {
    try {
      const { userId } = req.params;
      const { banned } = req.body;
      
      const user = await storage.updateUser(userId, { isBanned: banned });
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      const { password, ...userWithoutPassword } = user;
      res.json({ user: userWithoutPassword });
    } catch (error) {
      console.error('Admin ban user error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Admin: Edit username
  app.patch('/api/admin/users/:userId/username', requireAuth, requireAdmin, async (req: any, res) => {
    try {
      const { userId } = req.params;
      const { username } = req.body;
      
      // Validate username
      if (!username || username.length < 5 || username.length > 15 || !/^[a-zA-Z]+$/.test(username)) {
        return res.status(400).json({ error: 'Username must be 5-15 letters only' });
      }
      
      // Check if username is taken
      const existingUser = await storage.getUserByUsername(username);
      if (existingUser && existingUser.id !== userId) {
        return res.status(400).json({ error: 'Username already exists' });
      }
      
      const user = await storage.updateUser(userId, { username });
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }
      
      const { password, ...userWithoutPassword } = user;
      res.json({ user: userWithoutPassword });
    } catch (error) {
      console.error('Admin edit username error:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Clean expired sessions periodically
  setInterval(async () => {
    await storage.cleanExpiredSessions();
  }, 60 * 60 * 1000); // Every hour

  const httpServer = createServer(app);

  // WebSocket Server Setup for Real-time Messaging (Zero-Logging)
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  // Connected users map: userId -> WebSocket connection
  const connectedUsers = new Map<string, { ws: WebSocket; user: User }>();
  
  // Offline message queue: userId -> messages[] (zero-logging: in-memory only)
  const offlineMessageQueue = new Map<string, Array<{
    senderId: string;
    senderUsername: string;
    recipientId: string;
    content: string;
    timestamp: number;
    messageId: string;
    groupId?: string; // Optional for group messages
    groupName?: string; // Optional group name for display
  }>>();

  // WebSocket authentication helper
  const authenticateWebSocket = async (sessionToken: string): Promise<User | null> => {
    try {
      const session = await storage.getSession(sessionToken);
      if (!session) return null;

      const user = await storage.getUser(session.userId);
      if (!user || user.isBanned) return null;

      return user;
    } catch (error) {
      console.error('WebSocket auth error:', error);
      return null;
    }
  };

  wss.on('connection', (ws: WebSocket) => {
    console.log('New WebSocket connection');
    let authenticatedUser: User | null = null;

    // Handle incoming messages
    ws.on('message', async (data: Buffer) => {
      try {
        const rawMessage = JSON.parse(data.toString());
        const validatedMessage = wsMessageSchema.parse(rawMessage);

        switch (validatedMessage.type) {
          case 'authenticate':
            // Authenticate the WebSocket connection
            const user = await authenticateWebSocket(validatedMessage.sessionToken);
            if (user) {
              authenticatedUser = user;
              connectedUsers.set(user.id, { ws, user });
              
              // Send authentication success
              ws.send(JSON.stringify({
                type: 'auth_success',
                user: { id: user.id, username: user.username, isAdmin: user.isAdmin }
              }));

              // Update user's last active time
              await storage.updateUser(user.id, { lastActive: new Date() });
              
              // Deliver any queued offline messages
              const queuedMessages = offlineMessageQueue.get(user.id);
              if (queuedMessages && queuedMessages.length > 0) {
                for (const queuedMessage of queuedMessages) {
                  if (queuedMessage.groupId) {
                    // Group message
                    ws.send(JSON.stringify({
                      type: 'new_group_message',
                      data: {
                        id: queuedMessage.messageId,
                        content: queuedMessage.content,
                        senderId: queuedMessage.senderId,
                        senderUsername: queuedMessage.senderUsername,
                        groupId: queuedMessage.groupId,
                        groupName: queuedMessage.groupName,
                        timestamp: queuedMessage.timestamp,
                        encrypted: false
                      }
                    }));
                  } else {
                    // Direct message
                    ws.send(JSON.stringify({
                      type: 'new_message',
                      data: {
                        id: queuedMessage.messageId,
                        content: queuedMessage.content,
                        senderId: queuedMessage.senderId,
                        senderUsername: queuedMessage.senderUsername,
                        recipientId: queuedMessage.recipientId,
                        timestamp: queuedMessage.timestamp,
                        encrypted: false
                      }
                    }));
                  }
                }
                // Clear delivered messages from queue
                offlineMessageQueue.delete(user.id);
              }
              
              // Simplified: Minimal logging (zero-logging architecture)
            } else {
              ws.send(JSON.stringify({ type: 'auth_error', message: 'Invalid session' }));
              ws.close();
            }
            break;

          case 'message':
            if (!authenticatedUser) {
              ws.send(JSON.stringify({ type: 'error', message: 'Not authenticated' }));
              return;
            }

            // ZERO-LOGGING: Messages are never stored in database
            // Handle both direct messages (recipientId) and group messages (groupId)
            if (validatedMessage.data.recipientId) {
              // Direct message handling
              const recipientConnection = connectedUsers.get(validatedMessage.data.recipientId);
              
              if (recipientConnection && recipientConnection.ws.readyState === WebSocket.OPEN) {
                // Forward message to recipient
                recipientConnection.ws.send(JSON.stringify({
                  type: 'new_message',
                  data: {
                    ...validatedMessage.data,
                    senderId: authenticatedUser.id,
                    senderUsername: authenticatedUser.username,
                    timestamp: Date.now()
                  }
                }));

                // Send delivery confirmation to sender
                ws.send(JSON.stringify({
                  type: 'message_delivered',
                  messageId: validatedMessage.data.id
                }));
              } else {
                // Recipient is offline - queue message for delivery when they come online
                const queuedMessage = {
                  senderId: authenticatedUser.id,
                  senderUsername: authenticatedUser.username,
                  recipientId: validatedMessage.data.recipientId,
                  content: validatedMessage.data.content,
                  timestamp: Date.now(),
                  messageId: validatedMessage.data.id
                };
                
                if (!offlineMessageQueue.has(validatedMessage.data.recipientId)) {
                  offlineMessageQueue.set(validatedMessage.data.recipientId, []);
                }
                offlineMessageQueue.get(validatedMessage.data.recipientId)!.push(queuedMessage);
                
                // Send queued confirmation to sender
                ws.send(JSON.stringify({
                  type: 'message_queued',
                  messageId: validatedMessage.data.id,
                  reason: 'recipient_offline'
                }));
              }
            } else if (validatedMessage.data.groupId) {
              // Group message handling - broadcast to all group members
              try {
                // Verify user is a member of the group
                const isMember = await storage.isGroupMember(validatedMessage.data.groupId, authenticatedUser.id);
                if (!isMember) {
                  ws.send(JSON.stringify({
                    type: 'error',
                    message: 'Access denied: Not a member of this group'
                  }));
                  return;
                }

                // Get all group members
                const group = await storage.getGroup(validatedMessage.data.groupId);
                if (!group) {
                  ws.send(JSON.stringify({
                    type: 'error',
                    message: 'Group not found'
                  }));
                  return;
                }

                // Broadcast message to all group members (except sender)
                let deliveredCount = 0;
                let queuedCount = 0;

                for (const member of group.members) {
                  if (member.id === authenticatedUser.id) continue; // Skip sender

                  const memberConnection = connectedUsers.get(member.id);
                  if (memberConnection && memberConnection.ws.readyState === WebSocket.OPEN) {
                    // Send to online member
                    memberConnection.ws.send(JSON.stringify({
                      type: 'new_group_message',
                      data: {
                        ...validatedMessage.data,
                        senderId: authenticatedUser.id,
                        senderUsername: authenticatedUser.username,
                        timestamp: Date.now(),
                        encrypted: false
                      }
                    }));
                    deliveredCount++;
                  } else {
                    // Queue for offline member (zero-logging: in-memory only)
                    const queuedMessage = {
                      senderId: authenticatedUser.id,
                      senderUsername: authenticatedUser.username,
                      recipientId: member.id,
                      content: validatedMessage.data.content,
                      timestamp: Date.now(),
                      messageId: validatedMessage.data.id,
                      groupId: validatedMessage.data.groupId,
                      groupName: group.name
                    };
                    
                    if (!offlineMessageQueue.has(member.id)) {
                      offlineMessageQueue.set(member.id, []);
                    }
                    offlineMessageQueue.get(member.id)!.push(queuedMessage);
                    queuedCount++;
                  }
                }

                // Send delivery confirmation to sender
                ws.send(JSON.stringify({
                  type: 'group_message_delivered',
                  messageId: validatedMessage.data.id,
                  deliveredCount,
                  queuedCount,
                  totalMembers: group.members.length - 1 // Exclude sender
                }));

              } catch (error) {
                console.error('Group message error:', error);
                ws.send(JSON.stringify({
                  type: 'error',
                  message: 'Failed to send group message'
                }));
              }
            } else {
              ws.send(JSON.stringify({
                type: 'error',
                message: 'Message must have either recipientId or groupId'
              }));
            }
            break;

          case 'typing':
            if (!authenticatedUser) {
              ws.send(JSON.stringify({ type: 'error', message: 'Not authenticated' }));
              return;
            }

            // Forward typing indicator to recipient
            const typingRecipient = connectedUsers.get(validatedMessage.recipientId);
            if (typingRecipient && typingRecipient.ws.readyState === WebSocket.OPEN) {
              typingRecipient.ws.send(JSON.stringify({
                type: 'user_typing',
                senderId: authenticatedUser.id,
                senderUsername: authenticatedUser.username,
                isTyping: validatedMessage.isTyping
              }));
            }
            break;

          case 'user_status':
            if (!authenticatedUser) {
              ws.send(JSON.stringify({ type: 'error', message: 'Not authenticated' }));
              return;
            }
            
            // Broadcast user status to all connected users
            const statusMessage = JSON.stringify({
              type: 'user_status_update',
              userId: authenticatedUser.id,
              username: authenticatedUser.username,
              status: validatedMessage.status
            });

            connectedUsers.forEach(({ ws: clientWs }) => {
              if (clientWs !== ws && clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(statusMessage);
              }
            });
            break;
        }
      } catch (error) {
        console.error('WebSocket message error:', error);
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Invalid message format'
        }));
      }
    });

    // Handle connection close
    ws.on('close', () => {
      if (authenticatedUser) {
        connectedUsers.delete(authenticatedUser.id);
        console.log(`User ${authenticatedUser.id} disconnected`); // Zero-logging: use opaque ID only

        // Broadcast offline status to all connected users
        const offlineMessage = JSON.stringify({
          type: 'user_status_update',
          userId: authenticatedUser.id,
          username: authenticatedUser.username,
          status: 'offline'
        });

        connectedUsers.forEach(({ ws: clientWs }) => {
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(offlineMessage);
          }
        });
      }
    });

    // Handle connection errors
    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
      if (authenticatedUser) {
        connectedUsers.delete(authenticatedUser.id);
      }
    });
  });

  return httpServer;
}
