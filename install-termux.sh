#!/data/data/com.termux/files/usr/bin/bash
# Masar (مسار) on Android through Termux — no Docker, no root, no cloud.
#
#   pkg install curl
#   curl -fsSL https://raw.githubusercontent.com/samsemmmjm-svg/life-os/main/install-termux.sh -o install-termux.sh
#   bash install-termux.sh
#
# The app is then built inside Termux and served on http://127.0.0.1:3000.
set -euo pipefail

say() { printf '\n\033[36m%s\033[0m\n' "$*"; }
die() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

if [ "${PREFIX:-}" != "/data/data/com.termux/files/usr" ]; then
  die "This script is for Termux on Android. On a computer use Docker instead: docker compose up -d"
fi

say "1/4 · تحديث الحزم وتثبيت Node.js و Git"
pkg update -y >/dev/null 2>&1 || true
pkg install -y nodejs git >/dev/null

node -e 'const [a,b,c] = process.versions.node.split(".").map(Number); process.exit(a > 20 || (a === 20 && b >= 19) ? 0 : 1)' \
  || die "Node.js 20.19+ is required, this Termux has $(node -v). Try: pkg upgrade nodejs"

say "2/4 · تنزيل مسار"
target="${HOME}/life-os"
if [ -d "$target/.git" ]; then
  git -C "$target" pull --ff-only
else
  git clone --depth 1 https://github.com/samsemmmjm-svg/life-os.git "$target"
fi
cd "$target"

say "3/4 · تثبيت الاعتماديات والبناء (قد يأخذ دقائق)"
npm ci --no-audit --no-fund || npm install --no-audit --no-fund
npm run build

say "4/4 · جاهز"
cat <<'EOF'
شغّل التطبيق:
  cd ~/life-os && npm start

ثم افتح المتصفح على:
  http://127.0.0.1:3000

أول مرة: اضبط رمز الدخول من داخل التطبيق (لا حاجة لتعديل أي ملف).

نصائح لأندرويد:
  • termux-wake-lock   يمنع النظام من إيقاف الخادم
  • ثبّت الصفحة على الشاشة الرئيسية ليصبح شبه تطبيق
  • بياناتك في ~/life-os/data — انسخها أو صدّرها من التطبيق
EOF
