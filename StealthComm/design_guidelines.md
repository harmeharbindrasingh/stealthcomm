# Design Guidelines for Secure Messaging App

## Design Approach
**Selected Approach**: Design System (Material Design influenced)
**Justification**: Utility-focused application prioritizing security, trust, and efficient communication. Users need clear visual cues for encryption status, admin controls, and seamless messaging experience.

## Core Design Elements

### Color Palette
**Primary Colors**:
- Dark Mode: 220 15% 12% (deep blue-gray background)
- Light Mode: 220 10% 98% (off-white background)
- Brand Accent: 210 100% 56% (trust-inspiring blue)

**Security Indicators**:
- Encrypted: 120 60% 45% (secure green)
- Warning: 25 95% 53% (amber)
- Error: 0 75% 60% (red)

**Neutral Grays**:
- Text Primary: 220 10% 95% (dark mode) / 220 15% 20% (light mode)
- Text Secondary: 220 8% 70% (dark mode) / 220 10% 50% (light mode)
- Borders: 220 10% 25% (dark mode) / 220 8% 85% (light mode)

### Typography
- **Primary Font**: Inter (Google Fonts)
- **Headers**: 600 weight, sizes from text-lg to text-3xl
- **Body**: 400 weight, text-sm and text-base
- **Code/Usernames**: JetBrains Mono, 500 weight

### Layout System
**Spacing Units**: Use Tailwind units of 2, 4, 6, 8, and 12
- Micro spacing: p-2, m-2
- Component spacing: p-4, gap-4
- Section spacing: p-6, my-8
- Page margins: p-8, max-w-6xl

### Component Library

**Authentication Pages**:
- Centered single-column layout (max-w-md)
- Card-based forms with subtle shadows
- Large, clear input fields with floating labels
- Primary CTA buttons with loading states
- Security badges showing encryption status

**Messaging Interface**:
- Three-panel layout: contacts, chat, user info
- Message bubbles with encryption indicators
- Timestamp styling: text-xs, muted
- Online status dots: small colored circles
- Search bars with magnifying glass icons

**Admin Portal**:
- Dashboard layout with sidebar navigation
- Data tables with zebra striping
- Action buttons grouped in button bars
- Confirmation modals for destructive actions
- Status badges for user states (active, banned)

**Navigation**:
- Top navigation bar with app branding
- Breadcrumb navigation for admin sections
- Tab navigation for different chat sections
- Floating action button for new conversations

**Security Elements**:
- Lock icons for encrypted conversations
- Shield icons for security settings
- Warning triangles for unverified contacts
- Green checkmarks for verified encryption

### Key Design Principles
1. **Trust Through Transparency**: Clear visual indicators for encryption status
2. **Minimal Cognitive Load**: Clean interfaces focusing on essential actions
3. **Security First**: Visual hierarchy emphasizes security features
4. **Accessibility**: High contrast ratios, keyboard navigation support
5. **Responsive Design**: Mobile-first approach with touch-friendly targets

### Specific UI Patterns
- Message bubbles: Rounded corners (rounded-2xl), distinct colors for sent/received
- Input fields: Rounded borders (rounded-lg), focus rings in brand color
- Buttons: Solid primary actions, outline secondary actions
- Cards: Subtle shadows (shadow-sm), rounded corners (rounded-xl)
- Icons: Use Heroicons for consistency, 20px and 24px sizes

### Animation Guidelines
- Minimal animations: Only for loading states and message delivery
- Smooth transitions: 200ms duration for hover states
- Focus indicators: Subtle ring animations on form focus
- No decorative animations that could distract from security focus

This design emphasizes trust, security, and usability while maintaining a modern, professional appearance suitable for a privacy-focused messaging application.