import express from "express";
import path from "path";
import { spawn, ChildProcess } from "child_process";
import fs from "fs";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;
const GO_PORT = process.env.GO_SERVER_PORT || "8085";
const GO_URL = `http://127.0.0.1:${GO_PORT}`;

app.use(express.json());

let goProcess: ChildProcess | null = null;

function ensureGoBackendRunning() {
  const binPath = path.join(process.cwd(), "bin", "shiftfuel");
  const homeGoBin = path.join(process.env.HOME || "", "go_dist", "bin", "go");

  if (fs.existsSync(binPath)) {
    console.log(`Starting compiled Go backend: ${binPath}`);
    goProcess = spawn(binPath, [], {
      env: { ...process.env, GO_SERVER_PORT: GO_PORT },
      stdio: "inherit",
    });
  } else if (fs.existsSync(homeGoBin)) {
    console.log("Compiling & running Go backend on startup...");
    goProcess = spawn(homeGoBin, ["run", "cmd/server/main.go"], {
      env: { ...process.env, GO_SERVER_PORT: GO_PORT },
      stdio: "inherit",
    });
  } else {
    console.log("Go binary not found, checking system go...");
    goProcess = spawn("go", ["run", "cmd/server/main.go"], {
      env: { ...process.env, GO_SERVER_PORT: GO_PORT },
      stdio: "inherit",
    });
  }

  if (goProcess) {
    goProcess.on("error", (err) => {
      console.error("Go backend error:", err.message);
    });
  }
}

// Proxy API requests to Go backend
app.use("/api", async (req, res) => {
  const targetUrl = `${GO_URL}/api${req.url}`;
  try {
    const fetchOptions: RequestInit = {
      method: req.method,
      headers: {
        "Content-Type": req.headers["content-type"] || "application/json",
      },
    };

    if (["POST", "PUT", "PATCH"].includes(req.method) && req.body) {
      fetchOptions.body = JSON.stringify(req.body);
    }

    const response = await fetch(targetUrl, fetchOptions);
    const contentType = response.headers.get("content-type") || "";
    
    let data: any;
    if (contentType.includes("application/json")) {
      data = await response.json();
    } else {
      const text = await response.text();
      try {
        data = JSON.parse(text);
      } catch {
        data = {
          status: "error",
          error: {
            code: response.ok ? "INVALID_RESPONSE" : "NOT_FOUND",
            message: text.trim() || `Backend returned status ${response.status}`,
          },
        };
      }
    }

    res.status(response.status).json(data);
  } catch (err: any) {
    console.error(`API proxy error for ${targetUrl}:`, err.message);
    res.status(503).json({
      status: "error",
      error: {
        code: "BACKEND_UNAVAILABLE",
        message: "Go backend API service is starting or unreachable.",
      },
    });
  }
});

async function startServer() {
  ensureGoBackendRunning();

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ShiftFuel Full-Stack Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
