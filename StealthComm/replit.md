# SecureChat - Encrypted Messaging App

## Overview
A secure messaging application with end-to-end encryption, zero-logging architecture, and admin controls. Built with React frontend, Express backend, and PostgreSQL database.

## Current Status
✅ **Authentication System**: Complete with PostgreSQL backend
- User registration and login with secure password hashing
- Session management with 24-hour expiry
- Rate limiting (5 attempts per 15 minutes)
- Admin user management capabilities

🔄 **In Progress**: WebSocket messaging system with zero-logging

## Architecture

### Frontend (React + TypeScript)
- Modern authentication UI with signup/login
- Messaging interface with sidebar navigation
- Admin panel for user management
- Theme support (light/dark mode)
- Client-side session management

### Backend (Express + PostgreSQL)
- RESTful API with authentication middleware
- PostgreSQL database with Drizzle ORM
- Secure password hashing with bcrypt
- Session-based authentication
- Rate limiting for brute-force protection

### Security Features
- **Zero-logging**: No message content stored in database
- **End-to-end encryption**: Client-side message encryption (planned)
- **Admin controls**: User banning, username editing
- **Secure sessions**: 24-hour session expiry with cleanup
- **Input validation**: Username (5-15 letters), email validation

## User Types
1. **Regular Users**: Can send/receive messages, search users, add contacts
2. **Admin Users**: All regular features + user management (ban/unban, edit usernames)

## Database Schema
- `users`: User accounts with secure password hashes
- `sessions`: Authentication sessions with expiry

## Environment Setup
- `DATABASE_URL`: PostgreSQL connection string (auto-configured in Replit)
- `ADMIN_PASSWORD`: Secure admin password (required in production)
- `SESSION_SECRET`: Session signing secret (auto-configured)

## Security Notes
- Admin password must be set via `ADMIN_PASSWORD` environment variable in production
- Session tokens should be migrated to httpOnly cookies for enhanced security
- Rate limiting is currently in-memory (should use Redis for production)

## Next Steps
1. Implement WebSocket messaging system
2. Add client-side encryption for messages
3. Enhance security with httpOnly cookies
4. Add real-time contact management

## Recent Changes
- Fixed critical admin password security vulnerability
- Added rate limiting for login attempts
- Improved error handling for unique constraint violations
- Implemented secure cryptographic password generation