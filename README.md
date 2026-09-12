# Zyros

An intelligent, local-first Linux workstation copilot and LLM orchestration engine.

---

## Architecture Overview

Zyros consists of a React-based desktop frontend running inside a native Tauri v2 shell and a high-performance modular monolith backend written in Rust. The frontend communicates with the backend service over local HTTP REST endpoints and Server-Sent Events (SSE) streaming on `http://127.0.0.1:8008`, while Tauri manages native windowing and OS-level bindings. The backend utilizes a Command Query Responsibility Segregation (CQRS) architecture with dedicated buses to handle hardware probing, profile onboarding, chat session lifecycle, and local Ollama / cloud LLM inference routing.

For complete design diagrams, CQRS message flow, and domain module breakdowns, see [docs/architecture.md](docs/architecture.md).

---

## Tech Stack

### Frontend
- **Framework**: React 19, TypeScript 5.8
- **Build Tool**: Vite 8
- **Styling**: Tailwind CSS 3.4, Custom CSS (Clash Display, Playfair Display typography)
- **Desktop Shell**: Tauri v2 (`@tauri-apps/cli` 2.11, `tauri` 2.11)

### Backend
- **Language**: Rust (2024 edition, toolchain 1.77+)
- **Runtime**: Tokio 1.53 (multi-threaded async runtime)
- **Web Framework**: Axum 0.8 (HTTP routing, JSON payload parsing, and SSE event streaming)
- **HTTP Client**: Reqwest 0.12 (asynchronous client for Ollama API and cloud LLM providers)
- **Serialization**: Serde 1.0, Serde JSON 1.0
- **Logging & Diagnostics**: Tracing 0.1, Tracing-Subscriber 0.3, Nix 0.31

---

## Repo Structure

```
Zyros/
├── frontend/             # React 19 TypeScript web application and Tauri desktop wrapper
│   ├── src/              # React UI components, settings views, and chat workspaces
│   │   ├── components/   # Modular UI views (Settings, Chat, HardwareProfile, Suggestions)
│   │   ├── constants/    # Local model catalog specifications and provider definitions
│   │   └── layout/       # Navigation sidebar and application frame components
│   ├── src-tauri/        # Rust crate for Tauri native desktop window management
│   ├── public/assets/    # Static assets, fonts, brand logos, and profile icons
│   ├── package.json      # Node.js dependencies and frontend build scripts
│   └── vite.config.ts    # Vite bundler, React plugin, and proxy configuration
├── backend/              # Rust modular monolith service with CQRS architecture
│   ├── src/
│   │   ├── shared/       # CQRS primitives (CommandBus, QueryBus, traits, AppError)
│   │   ├── system/       # Hardware probing module (CPU cores, RAM, disk, GPU vendor)
│   │   ├── onboard/      # Workstation onboarding, model recommender, and BYOK storage
│   │   ├── chat/         # CQRS chat domain, session persistence, and LLM clients
│   │   └── main.rs       # Service entry point, route aggregation, and tracing setup
│   └── Cargo.toml        # Rust package dependencies and build definitions
├── docs/                 # Technical documentation, API schemas, and architecture guides
├── tests/                # System integration and end-to-end Python test scripts
├── config.json           # Global workstation and port binding configuration
├── install.sh            # Setup and dependency check wizard
└── LICENSE               # MIT License declaration
```

---

## Prerequisites

Ensure the following runtimes and system packages are installed on your workstation:

- **Rust Toolchain**: `rustc` and `cargo` version `1.77.2` or later (`rustup default stable`)
- **Node.js**: `v18.0.0` or later (LTS `v20.x` or `v22.x` recommended), `npm` version `9.0.0` or later
- **Ollama**: `v0.1.30` or later (required for local offline LLM inference; running on `http://localhost:11434`)
- **Linux System Libraries** (required for compiling the Tauri desktop shell):
  ```bash
  # Debian / Ubuntu / Pop!_OS
  sudo apt update && sudo apt install -y build-essential libwebkit2gtk-4.1-dev libssl-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev

  # Arch Linux / Manjaro
  sudo pacman -Syu --needed base-devel webkit2gtk-4.1 openssl gtk3 libappindicator-gtk3 librsvg
  ```

---

## Setup

Set up the frontend and backend components in separate steps.

### 1. Backend Setup

```bash
# Navigate to the backend directory
cd backend

# Verify toolchain and compile dependencies
cargo build

# Return to repository root
cd ..
```

### 2. Frontend Setup

```bash
# Navigate to the frontend directory
cd frontend

# Install Node.js dependencies
npm install

# Return to repository root
cd ..
```

---

## Running Locally

### Development Mode

Run the backend and the frontend in separate terminal windows.

**Terminal 1 — Rust Backend Service:**
```bash
cd backend
cargo run
```
The backend starts on `http://127.0.0.1:8008`.

**Terminal 2 — Tauri Desktop Application:**
```bash
cd frontend
npx tauri dev
```
This boots the Vite development server on `http://localhost:3000` and launches the native Tauri desktop window.

> **Alternative (Browser Only):** To test the web client in a browser without launching the native Tauri desktop window, run `npm run dev` in `frontend/` and navigate to `http://localhost:3000`.

### Production Build

**1. Compile the Backend Release Binary:**
```bash
cd backend
cargo build --release
```
The optimized executable will be located at `backend/target/release/backend`.

**2. Compile the Frontend & Desktop Bundle:**
```bash
cd frontend
npx tauri build
```
The production bundle and Linux installation packages (`.deb`, `.AppImage`) will be generated under `frontend/src-tauri/target/release/bundle/`.

---

## Environment Variables

Zyros works out of the box using default localhost loopback configurations. The following optional environment variables can be set:

| Variable Name | Status | Description | Default / Example Value |
|---|---|---|---|
| `PORT` | Optional | Port on which the Rust backend service listens | `8008` |
| `OLLAMA_HOST` | Optional | Address of the local Ollama inference service | `http://127.0.0.1:11434` |
| `OPENAI_API_KEY` | Optional | Bring-Your-Own-Key fallback for OpenAI models | `sk-proj-...` |
| `ANTHROPIC_API_KEY` | Optional | Bring-Your-Own-Key fallback for Claude models | `sk-ant-...` |
| `GEMINI_API_KEY` | Optional | Bring-Your-Own-Key fallback for Google Gemini | `AIzaSy...` |
| `GROQ_API_KEY` | Optional | Bring-Your-Own-Key fallback for Groq LPUs | `gsk_...` |
| `RUST_LOG` | Optional | Tracing level filter for backend output | `info` (or `debug`) |

---

## Testing

Run unit, type check, and integration tests for each side independently.

### Backend Tests
```bash
cd backend
cargo test
```

### Frontend Type Checks & Linting
```bash
cd frontend
npm run build
npm run lint
```

### End-to-End Integration Suite
```bash
# Ensure the backend is running on port 8008, then execute:
python3 tests/integration_test.py
```

---

## Known Limitations & Current Status

- **Development Status**: Zyros is currently under active development (pre-1.0 prototype). APIs and storage schemas may evolve between minor versions.
- **Local Inference Requirement**: Local model execution requires an active Ollama process on `localhost:11434`. If Ollama is not running, local model execution will fail with connection errors until started.
- **Desktop Target Validation**: Native desktop packaging is actively tested on Linux (X11 and Wayland via WebKitGTK). macOS and Windows builds via Tauri are in progress and not yet continuously validated in CI.
- **Storage**: User profiles and conversation histories are stored locally in `backend/user_data.json` and `backend/chat_history.json`. Multi-device synchronization is not yet supported.

---

## License

This project is licensed under the [MIT License](LICENSE).
