#!/bin/bash
set -e
cd "$(dirname "$0")"
export OPS_PORT="${OPS_PORT:-8768}"
if [[ "${OPS_LOCAL_PREVIEW:-0}" != 1 ]] && curl -sS -D - -o /dev/null "http://127.0.0.1:$OPS_PORT/index.html" 2>/dev/null | grep -qi '^X-Ops-Mode: preview'; then
  echo '已检测到本地预览，另用独立端口启动完整工作台。'
  export OPS_PORT=8766
fi
url="http://127.0.0.1:$OPS_PORT/index.html?lang=zh#case/S009"
if curl -fsS --max-time 2 "http://127.0.0.1:$OPS_PORT/connectivity.mjs" 2>/dev/null | grep -q 'function checkConnection'; then
  echo "工作台已经运行 $url"
  if [[ "$OPS_NO_OPEN" != 1 ]]; then open "$url"; fi
  exit 0
fi
for runtime in "$(command -v node || true)" "$HOME"/.nvm/versions/node/v*/bin/node /opt/homebrew/bin/node /usr/local/bin/node; do
  if [[ -x "$runtime" ]] && "$runtime" -e 'process.exit(Number(process.versions.node.split(".")[0])>=24?0:1)'; then
    if [[ "$OPS_NO_OPEN" != 1 ]]; then
      (for i in {1..30}; do
        if curl -fsS --max-time 1 "http://127.0.0.1:$OPS_PORT/connectivity.mjs" 2>/dev/null | grep -q 'function checkConnection'; then open "$url"; break; fi
        sleep 0.25
      done) &
    fi
    echo "请保留此窗口，按 Control+C 停止服务。" >&2
    exec "$runtime" --env-file-if-exists=.env.local server/ops.mjs
  fi
done
echo "请安装 Node.js 24 或更新版本。" >&2
exit 1
