# Zyros Frontend

The desktop interface and user experience layer for Zyros, built with React 19, TypeScript, Tailwind CSS, and Tauri v2.

---

## Overview

The frontend application provides a workstation copilot interface featuring hardware profiling visualizations, dynamic local open-weight LLM catalog browsing, real-time Ollama model pulling via Server-Sent Events (SSE), Bring-Your-Own-Key (BYOK) cloud provider configuration, and conversational multi-turn chat workspaces.

---

## Tech Stack

- **Framework**: React 19 (`react`, `react-dom`)
- **Language**: TypeScript 5.8
- **Build Tool**: Vite 8
- **Desktop Shell**: Tauri v2 (`@tauri-apps/api` 2.11, `@tauri-apps/cli` 2.11)
- **Styling**: Tailwind CSS 3.4, PostCSS, Autoprefixer
- **Typography & Assets**: Clash Display, Playfair Display, Lucide React icons

---

## Directory Structure

```
frontend/
├── src/
│   ├── components/       # UI views (Home, Settings, LlmSuggestions, OllamaSetup, SystemSpecs)
│   ├── constants/        # Centralized local model catalog and cloud provider definitions
│   ├── layout/           # Sidebar navigation, header bars, and responsive wrappers
│   ├── App.tsx           # Top-level routing, session management, and state orchestration
│   ├── main.tsx          # React application root entry point
│   └── index.css         # Tailwind directives and custom typography styles
├── src-tauri/            # Tauri desktop configuration and native OS window bindings
│   ├── src/              # Native Tauri entry point (main.rs, lib.rs)
│   ├── Cargo.toml        # Tauri Rust crate dependencies
│   └── tauri.conf.json   # Window size, capabilities, identifier, and security permissions
├── public/assets/        # Static images, brand logos, and vector assets
├── package.json          # Frontend scripts and Node.js dependencies
├── tsconfig.json         # TypeScript compiler configuration
└── vite.config.ts        # Vite configuration with React plugin and dev proxy
```

---

## Prerequisites

- **Node.js**: `v18.0.0` or later (`v20.x` or `v22.x` recommended)
- **npm**: `v9.0.0` or later
- **Tauri System Dependencies** (for desktop compilation):
  ```bash
  # Debian / Ubuntu / Pop!_OS
  sudo apt install -y libwebkit2gtk-4.1-dev build-essential curl wget file libssl-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev

  # Arch Linux / Manjaro
  sudo pacman -Syu --needed base-devel webkit2gtk-4.1 openssl gtk3 libappindicator-gtk3 librsvg
  ```

---

## Setup & Installation

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

---

## Running in Development

### Browser / Web Dev Server (Port 3000)

```bash
npm run dev
```

The application will be accessible at `http://localhost:3000`.

### Tauri Native Desktop Shell

```bash
npm run tauri dev
```

---

## Building for Production

### Web Bundle
```bash
npm run build
```
Build output is generated in `frontend/dist/`.

### Native Desktop Binary
```bash
npm run tauri build
```
Packaged binaries and installers (`.deb`, `.AppImage`, or distro packages) will be generated in `frontend/src-tauri/target/release/bundle/`.
