# 👁️ Agent Code Editor (Deus)

![Agent Code Editor Banner](docs/assets/banner.png) <!-- Update this with an actual screenshot when available -->

**Agent Code Editor (Deus)** is a next-generation, AI-first Integrated Development Environment (IDE) built for the future of software engineering. It seamlessly combines a breathtaking, WebGL-powered interactive landing interface with a fully-fledged, production-ready Pro Monaco IDE.

Experience a coding environment where AI isn't just an afterthought—it's the core of the engine.

---

## ✨ Key Features

### 🤖 Liquid AI Agents
Fluidly switch between the world's most powerful language models mid-conversation. The AI adapts to your codebase dynamically.
- **Supported Providers**: OpenAI (GPT-4o), Anthropic (Claude 3.5 Sonnet), Google (Gemini 1.5 Pro), Groq, and native Cursor Cloud Agent integration.
- **Persistent Memory**: The AI remembers the context of every single chat independently. Switch between chats without losing your train of thought.

### 📁 Isolated Filesystem Workspaces
Say goodbye to cross-contamination. Every single chat session and project is automatically provisioned its own perfectly isolated filesystem directory. 
- AI agents write, read, and execute code within these sandboxed directories.
- Seamlessly synchronize your landing page chats into the Pro IDE for serious multi-file refactoring.

### ⚡ Lightning-Fast Pro IDE
When a chat requires serious engineering, click **PRO** to instantly teleport your isolated workspace into a fully featured Monaco-based IDE.
- Advanced syntax highlighting, file tree management, and split-pane terminal.
- Live local backend synchronization (`chokidar` file watching).

### 🎨 State-of-the-Art UI/UX
Designed to feel like software from the future.
- **WebGL Liquid Eye**: An interactive, mouse-tracking, blinking AI avatar rendered in pure WebGL.
- **Procedural Noise Shaders**: Real-time film grain and visual sweep effects.
- **Glassmorphism**: A sleek, dark-themed UI with translucent panels and glowing accents.

---

## 🚀 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v18 or higher)
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/your-username/agent-code-editor.git
   cd agent-code-editor
   ```

2. **Install dependencies**
   ```bash
   cd backend
   npm install
   ```

3. **Start the Application**
   ```bash
   # From the root directory, simply run:
   ./run.bat
   ```
   *(Or manually run `npm start` inside the `backend` directory).*

4. **Open in Browser**
   Navigate to `http://localhost:3001` to access the Liquid Landing Page.

---

## ⚙️ Configuration

No hardcoded API keys are required! All configuration is handled dynamically via the UI and securely stored in your browser's local storage.
- Click the **Settings Gear** in the landing page to enter your API keys for OpenAI, Anthropic, Gemini, Groq, or Cursor.

---

## 📂 Project Structure

- `/backend` - Express.js server, API routing, filesystem management, and WebSocket terminal.
- `/frontend` - The React-based Pro IDE (Monaco Editor integration).
- `/landing` - The WebGL-powered Chat/Landing Interface.
- `/data/projects` - Where your isolated AI workspaces and chat histories are automatically stored.
- `/docs` - GitHub Pages static promotional landing site.

---

## 📜 License

This project is licensed under the MIT License. Feel free to use, modify, and distribute.

*Built for the future of coding.*