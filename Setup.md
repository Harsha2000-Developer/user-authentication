# Node API Template Setup

This document explains how to install and run the Node API Template locally.

## Prerequisites

- Node.js installed and available on your `PATH` (`node --version`).
- Yarn Classic (Yarn 1.x) installed and available on your `PATH` (`yarn --version`). The repository's `yarn.lock` is a Yarn v1 lockfile.

## Install

Clone the repository and move into its directory:

```sh
git clone https://github.com/Harsha2000-Developer/node-api-template.git
cd node-api-template
```

Install the project dependencies:

```sh
yarn install
```

To install exactly the dependency versions recorded in `yarn.lock` (for example, in CI), use:

```sh
yarn install --frozen-lockfile
```

## Run the API

Start the app in development mode:

```sh
yarn app:develop
```

This script compiles TypeScript from `src/` into `build/`, then starts the compiled server with Node.js. The server listens on port `8080`.

Check that it is responding:

```sh
curl http://localhost:8080/
```

Expected response:

```text
Hello World!
```

Stop the server with `Ctrl+C`. Run `yarn app:develop` again after source changes; this script does not watch for changes or restart automatically.

## Project notes

- The application entry point is `src/server.ts`.
- The current API has one route: `GET /`.
- No environment variables or database are required by the current application.
- `build/` and `node_modules/` are generated locally and are ignored by Git.