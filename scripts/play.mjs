import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(currentDir, "..");
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:5173/game.html";

async function isGameAlreadyRunning(url) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(1200)
    });
    return response.ok;
  } catch {
    return false;
  }
}

function run(command, args) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(command, args, {
      cwd: projectRoot,
      stdio: "inherit"
    });

    child.on("exit", (code) => {
      if (code === 0) {
        resolveRun();
        return;
      }
      rejectRun(new Error(`${command} ${args.join(" ")} exited with code ${code ?? "unknown"}`));
    });

    child.on("error", rejectRun);
  });
}

function openBrowser(url) {
  if (process.env.NO_OPEN_BROWSER === "1") {
    return;
  }

  if (process.platform === "darwin") {
    spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    return;
  }

  if (process.platform === "win32") {
    spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
    return;
  }

  spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
}

async function ensureDependencies() {
  if (existsSync(resolve(projectRoot, "node_modules"))) {
    return;
  }

  console.log("首次运行，正在安装依赖...");
  await run(npmCommand, ["install"]);
}

async function main() {
  if (await isGameAlreadyRunning(gameUrl)) {
    console.log(`检测到已有游戏服务正在运行: ${gameUrl}`);
    openBrowser(gameUrl);
    return;
  }

  await ensureDependencies();

  console.log(`正在启动游戏服务: ${gameUrl}`);
  console.log("如果浏览器没有自动打开，请手动访问上面的地址。");

  setTimeout(() => openBrowser(gameUrl), 1500);

  const server = spawn(npmCommand, ["run", "dev:server"], {
    cwd: projectRoot,
    stdio: "inherit"
  });

  const forwardSignal = (signal) => {
    if (!server.killed) {
      server.kill(signal);
    }
  };

  process.on("SIGINT", () => forwardSignal("SIGINT"));
  process.on("SIGTERM", () => forwardSignal("SIGTERM"));

  server.on("exit", (code) => {
    process.exit(code ?? 0);
  });

  server.on("error", (error) => {
    console.error("启动开发服务器失败:", error);
    process.exit(1);
  });
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
