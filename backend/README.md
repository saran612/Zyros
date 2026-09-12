# Zyros Backend

High-performance, asynchronous modular monolith backend for Zyros written in Rust with Tokio and Axum.

---

## Overview

The Zyros backend is responsible for hardware discovery, workstation onboarding profiles, local Ollama model management, real-time download streaming via Server-Sent Events (SSE), CQRS command and query dispatching, multi-session chat history persistence, and multi-provider LLM inference (local Ollama + cloud BYOK).

---

## Architecture

The backend follows a **CQRS (Command Query Responsibility Segregation)** pattern:
- **Shared CQRS Infrastructure**: Generic `CommandBus` and `QueryBus` with type-safe message dispatching.
- **Hardware Probing (`system`)**: Probes CPU topology, available RAM/VRAM, disk space, and PCI GPU controllers.
- **Onboarding & Model Management (`onboard`)**: Model recommendation engine, dynamic Ollama tag resolution, instant on-device verification, and profile storage.
- **Chat & Inference (`chat`)**: Multi-turn conversation sessions and model execution engine.

---

## Tech Stack

- **Language**: Rust (2024 Edition, toolchain 1.77+)
- **Async Runtime**: Tokio 1.53 (multi-threaded work-stealing scheduler)
- **HTTP Framework**: Axum 0.8 (REST routing, JSON parsing, SSE streams)
- **HTTP Client**: Reqwest 0.12 (Ollama daemon communication and cloud API calls)
- **Serialization**: Serde 1.0, Serde JSON 1.0
- **Logging**: Tracing 0.1, Tracing-Subscriber 0.3

---

## Directory Structure

```
backend/
├── src/
│   ├── shared/           # CQRS CommandBus, QueryBus, traits, AppError
│   ├── system/           # Hardware detection (CPU, RAM, Disks, PCI GPUs)
│   ├── onboard/          # Onboarding, profile storage, recommender, Ollama runner
│   │   ├── commands/     # CQRS command handlers (SaveProfile, SaveApiKey, PullModel)
│   │   ├── queries/      # CQRS query handlers (GetProfile, GetInstalledModels)
│   │   ├── infra/        # Model runner, Ollama daemon HTTP caller, JSON storage
│   │   ├── domain.rs     # User profile and hardware recommendation domain models
│   │   └── http.rs       # Axum routes (/onboard/*, /system/*)
│   ├── chat/             # Chat CQRS domain, session store, LLM client
│   └── main.rs           # Service bootstrapping, Axum router, and port binding
├── Cargo.toml            # Rust workspace dependencies and build flags
└── README.md             # Backend documentation
```

---

## Prerequisites

- **Rust Toolchain**: `rustc` and `cargo` `1.77.2` or later
- **Ollama**: `v0.1.30` or later (for local inference; listening on `http://localhost:11434`)

---

## Setup & Running

### 1. Build Backend
```bash
cargo build
```

### 2. Run Tests
```bash
cargo test
```

### 3. Start Server (Port 8008)
```bash
cargo run
```
The server will start listening on `http://0.0.0.0:8008`.

---

## Key API Endpoints

- `GET /system/specs` — Workstation hardware diagnostics (CPU, RAM, Disks, GPUs)
- `GET /onboard/status` — Current user profile and active model configuration
- `GET /onboard/installed-models` — Installed models queried directly from local Ollama daemon
- `GET /onboard/run-model-stream?model={name}` — SSE streaming model verification and download
- `POST /onboard/api-key` — Configure Bring-Your-Own-Key cloud LLM credentials
- `GET /chat/sessions` — List conversation history
- `POST /chat/message` — Send message and receive LLM response
