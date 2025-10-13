# YouTube Knowledge Shelf - Chrome Extension

## Vision Statement
Create an intelligent YouTube video collection manager that transforms passive video consumption into an organized, searchable knowledge base. The extension serves as a "smart shelf" for YouTube-based learning, enabling users to capture, organize, and interact with their video knowledge through AI-enhanced insights and conversational queries.

## Core Problem
Users consume valuable educational content on YouTube but lack an effective way to:
- Organize and categorize their viewing for future reference
- Extract and retain key insights from watched content
- Connect related concepts across multiple videos
- Query their accumulated knowledge conversationally

## Solution Overview
A Chrome extension that captures YouTube video metadata, enhances it with AI-generated insights, and provides an intelligent interface for knowledge management and retrieval.

## Key Features

### Core Functionality (MVP)
1. **Video Capture & Storage**
   - One-click saving of YouTube video metadata (title, description, channel, duration, thumbnail)
   - Manual note-taking capability
   - Basic tagging system
   - Local storage with optional cloud sync

2. **Collection Management**
   - Searchable video library
   - Tag-based filtering and organization
   - Basic categorization system
   - Export/import capabilities

### Enhanced Functionality (AI-Powered)
3. **AI-Generated Insights**
   - Automatic tag generation based on video metadata
   - Content summaries from transcriptions (when available)
   - Thematic categorization
   - Relationship mapping between videos

4. **Knowledge Interaction**
   - Conversational AI interface for querying the collection
   - Topic-based knowledge retrieval ("What do I know about X?")
   - Cross-video insight synthesis
   - Learning path suggestions

## User Experience Flow

### Phase 1: Content Capture
1. **Discovery**: User watches a YouTube video they want to save
2. **Capture**: Click extension icon to open capture popup
3. **Preview**: Extension automatically fetches and displays:
   - Video metadata (title, channel, description, thumbnail)
   - Auto-generated tags (AI-powered)
   - Suggested categories
   - Summary (if transcript available)
4. **AI-Powered Customization** (Optional): User can provide natural language feedback such as:
   - "This video is about machine learning fundamentals, add it to my AI study collection"
   - "The summary missed the key point about data preprocessing, update it"
   - "Tag this as beginner-friendly and related to my Python learning path"
   - "Add a note that this connects to the neural networks video I saved last week"
   
   The AI processes this natural language input and automatically:
   - Updates relevant fields (tags, categories, summary, notes)
   - Assigns to appropriate collections
   - Identifies connections to existing entries
   - Refines the entry based on user's specific context and learning goals

5. **Save**: Store the enhanced entry to personal knowledge base

### Phase 2: Knowledge Management
1. **Access**: Open side panel or dedicated page to view collection
2. **Browse**: View videos by:
   - Recent additions
   - Categories/topics
   - Tags
   - Custom collections
3. **Search**: Find content through:
   - Text search across titles, descriptions, notes
   - Tag filtering
   - Advanced filters (channel, date, duration)
4. **Manual Editing**: User can directly modify any entry through:
   - **Quick Edit Mode**: Inline editing of tags, notes, and collections from the library view
   - **Detailed Edit Mode**: Full entry editor with access to all fields:
     - Personal notes and annotations
     - Custom tags (add/remove/modify)
     - Collection assignments
     - Personal rating (1-5 stars)
     - Category adjustments
     - Summary modifications
   - **Bulk Operations**: Select multiple entries for batch editing (tags, collections, categories)
   - **Entry Management**: Delete entries, duplicate for variations, or merge related entries

### Phase 3: Knowledge Interaction
1. **Query**: Ask natural language questions about the collection
2. **Retrieve**: AI analyzes the query and returns relevant videos with context
3. **Synthesize**: AI provides insights that span multiple videos
4. **Explore**: Discover connections and learning paths

## Technical Architecture

### Data Model
```
VideoEntry {
  id: string
  url: string
  metadata: {
    title: string
    description: string
    channel: string
    duration: number
    thumbnail: string
    publishDate: date
  }
  userContent: {
    notes: string
    customTags: string[]
    collections: string[]
    personalRating: number (1-5)
  }
  aiGenerated: {
    autoTags: string[]
    summary: string
    categories: string[]
    keyTopics: string[]
    relatedEntries: string[]
  }
  timestamps: {
    created: date
    lastAccessed: date
    lastModified: date
  }
}
```

### Progressive Enhancement Strategy
The extension is designed with a tiered approach:

**Tier 1: Basic Functionality**
- Works without AI integration
- Manual tagging and note-taking
- Basic search and filtering
- Suitable for users who want simple organization

**Tier 2: AI Enhancement**
- Requires AI service integration (Ollama/OpenAI/Gemini)
- Auto-tagging and categorization
- Content analysis and summaries
- Relationship discovery

**Tier 3: Advanced Intelligence**
- Conversational interface
- Cross-video synthesis
- Learning path recommendations
- Personalized insights

## Interface Design

### Design Philosophy
Minimalist and elegant approach prioritizing clarity, speed, and seamless integration with the YouTube experience. Every interface element serves a clear purpose without visual clutter.

### Primary Interfaces

#### 1. Capture Popup (Context-Aware Interface)

##### On YouTube Video Pages
**Triggered**: Click extension icon while on any YouTube video page
**Layout**: Compact modal overlay (400px width, adaptive height)
**Components**:
- **Video Preview Card**: Thumbnail, title, channel (non-editable)
- **AI-Generated Preview**: Tags, categories, summary in clean cards
- **Natural Language Input**: Single text area with placeholder "Tell me about this video or how to improve the entry..."
- **Action Buttons**: "Save" (primary) and "Save & Continue Editing" (secondary)
- **Navigation Header**: 
  - Extension logo/title (left)
  - **Library Icon**: Quick access to side panel (center-left)
  - **Dashboard Icon**: Open management page in new tab (center-right)
  - **Settings Icon**: Access to AI preferences (right)

**Interaction Flow**: Load → Preview → Optional feedback → Save (3 clicks maximum)

##### On Non-YouTube Pages
**Triggered**: Click extension icon on any other website
**Layout**: Simplified popup (320px width, adaptive height)
**Components**:
- **Welcome Message**: "Browse your YouTube knowledge collection"
- **Quick Stats Card**: Total videos, recent additions, top categories
- **Primary Actions**:
  - **"Open Library"** button → Opens side panel
  - **"Go to Dashboard"** button → Opens management page in new tab
- **Quick Search**: Small search bar with "Search your videos..." placeholder
- **Recent Videos**: 3-4 thumbnail previews of recently saved videos with click-to-view
- **Navigation Header**: Same as YouTube version for consistency

**Interaction Flow**: Click extension → Choose library/dashboard → Access full functionality

#### 2. Side Panel (Always Accessible)
**Activation**: Extension icon or keyboard shortcut (Ctrl+Shift+Y)
**Layout**: Slide-out panel from right (360px width, full height)
**Components**:
- **Search Bar**: Prominent at top with smart autocomplete
- **Quick Filters**: Horizontal pill buttons (Recent, Favorites, Collections)
- **Video Grid**: Compact cards with thumbnail, title, tags, and quick actions
- **Collection Navigator**: Collapsible tree view of custom collections
- **AI Chat Entry**: Minimal text input at bottom with AI avatar

**Interaction**: Persistent access, instant search, hover actions for quick edit

#### 3. Management Page (Full Experience)
**Access**: "Open Library" button from side panel or dedicated tab
**Layout**: Clean dashboard with sidebar navigation
**Components**:
- **Main Content Area**: 
  - Grid/List toggle for video display
  - Advanced filtering sidebar (collapsible)
  - Bulk selection toolbar (appears when items selected)
- **Left Sidebar**:
  - Collections tree with drag-drop
  - Smart categories (auto-generated)
  - Statistics overview (total videos, hours, top topics)
- **Header Bar**:
  - Search with advanced options
  - View controls (sort, filter, display density)
  - Import/Export actions

**Interaction**: Powerful but uncluttered, progressive disclosure of advanced features

#### 4. Chat Interface (AI Conversation)
**Integration**: Embedded within side panel and management page
**Layout**: Clean conversation thread with clear AI/user distinction
**Components**:
- **Message Bubbles**: User (right, blue), AI (left, subtle gray)
- **Video References**: Rich cards within AI responses showing relevant videos
- **Input Area**: Text field with microphone icon and send button
- **Context Indicators**: Subtle badges showing which videos/collections inform each response
- **Quick Actions**: Suggested follow-up questions as pill buttons

**Interaction**: Natural conversation flow with contextual video integration

### Visual Design System

#### Color Palette
- **Primary**: YouTube Red (#FF0000) for CTAs and active states
- **Secondary**: Clean grays (#F5F5F5, #E0E0E0, #9E9E9E) for structure
- **Text**: High contrast (#212121) with subtle secondary (#757575)
- **Accent**: Soft blue (#2196F3) for links and interactive elements

#### Typography
- **Headers**: Clean sans-serif (system font stack)
- **Body**: Readable 14px with 1.4 line height
- **UI Elements**: 12px for labels, 16px for inputs

#### Spacing & Layout
- **Grid**: 8px base unit for consistent spacing
- **Cards**: 16px padding, 8px border radius, subtle shadows
- **Interactive Elements**: 44px minimum touch target
- **White Space**: Generous spacing to avoid visual clutter

### Key UI Principles
- **Minimalism**: Every element has a clear purpose, remove unnecessary decoration
- **Speed**: One-click capture, instant search, keyboard shortcuts throughout
- **Contextual**: Show relevant information based on current task and user behavior
- **Progressive**: Basic features prominent, advanced features discoverable but not overwhelming
- **Consistent**: Unified design language across all interfaces
- **Accessible**: High contrast, keyboard navigation, screen reader support
