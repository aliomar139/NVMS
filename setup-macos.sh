#!/usr/bin/env bash
# =============================================================================
#  NVMS (CyberGuard Dashboard) - macOS one-shot installer (no Docker)
# =============================================================================
#  What this does:
#    1. Installs Homebrew if it is not already installed.
#    2. Installs only the missing tools (detect-then-install):
#         node, nmap, nuclei, ffuf, mongodb-community  -> brew formulae
#         OWASP ZAP                                     -> brew cask (ZAP.app)
#    3. Starts MongoDB as a brew service.
#    4. Detects ZAP.app and records its launcher path.
#    5. npm install + builds the React frontend.
#    6. Creates .env at the repo root (random JWT_SECRET, local MONGO_URI,
#       detected ZAP_PATH). An existing .env is never overwritten.
#
#  Usage:
#    chmod +x setup-macos.sh
#    ./setup-macos.sh
#
#  Do NOT run with sudo - Homebrew refuses to run as root. Raw nmap scans
#  (-sS / -O) need sudo at SCAN time, not install time (see the printed notes).
# =============================================================================
set -uo pipefail

# --- helpers ----------------------------------------------------------------
step() { printf "\n\033[36m=== %s ===\033[0m\n" "$1"; }
ok()   { printf "  \033[32m[OK]\033[0m %s\n" "$1"; }
warn() { printf "  \033[33m[!]\033[0m %s\n" "$1"; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="${1:-$SCRIPT_DIR}"

# --- 0. guard against running as root ---------------------------------------
if [ "${EUID:-$(id -u)}" -eq 0 ]; then
  echo "Do not run this script with sudo/root. Run it as your normal user." >&2
  exit 1
fi

echo "NVMS macOS installer starting (repo: $REPO_DIR)..."

# --- 1. Homebrew ------------------------------------------------------------
step "Checking for Homebrew"
if command -v brew >/dev/null 2>&1; then
  ok "Homebrew already installed."
else
  warn "Homebrew not found. Installing it now..."
  NONINTERACTIVE=1 /bin/bash -c \
    "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
fi

# Make sure brew is on PATH for this session (Apple Silicon vs Intel prefix).
if [ -x /opt/homebrew/bin/brew ]; then
  eval "$(/opt/homebrew/bin/brew shellenv)"
elif [ -x /usr/local/bin/brew ]; then
  eval "$(/usr/local/bin/brew shellenv)"
fi
command -v brew >/dev/null 2>&1 || { echo "Homebrew install failed; aborting." >&2; exit 1; }

# --- 2. Install tools (only what's missing) ---------------------------------
brew_formula() {  # $1 = formula name, $2 = command to test for
  local name="$1" cmd="$2"
  if command -v "$cmd" >/dev/null 2>&1 || brew list "$name" >/dev/null 2>&1; then
    ok "$name already present - skipping."
  else
    echo "  -> brew install $name"
    brew install "$name" || warn "brew install $name failed - check output above."
  fi
}

step "Installing CLI tools via Homebrew"
brew_formula node   node
brew_formula nmap   nmap
brew_formula nuclei nuclei
brew_formula ffuf   ffuf

# MongoDB needs the mongodb/brew tap
step "Installing MongoDB"
if command -v mongod >/dev/null 2>&1 || brew list mongodb-community >/dev/null 2>&1; then
  ok "MongoDB already present - skipping."
else
  brew tap mongodb/brew
  # Newer Homebrew versions refuse packages from outside its own list until you trust them.
  # This trusts only the two MongoDB packages needed here.
  # Older versions have no "trust" command and do not need it.
  brew trust --formula mongodb/brew/mongodb-community mongodb/brew/mongodb-database-tools 2>/dev/null || true
  echo "  -> brew install mongodb-community"
  brew install mongodb-community || warn "MongoDB install failed - check output above."
fi

# OWASP ZAP (GUI cask -> /Applications/ZAP.app)
step "Installing OWASP ZAP"
if [ -d "/Applications/ZAP.app" ] || [ -d "$HOME/Applications/ZAP.app" ] \
   || brew list --cask zap >/dev/null 2>&1; then
  ok "ZAP already present - skipping."
else
  echo "  -> brew install --cask zap"
  brew install --cask zap || warn "ZAP cask install failed - check output above."
fi

# --- 2b. Fetch Nuclei templates (needed before the first Nuclei scan) -------
step "Updating Nuclei templates"
if command -v nuclei >/dev/null 2>&1; then
  nuclei -update-templates >/dev/null 2>&1 \
    && ok "Nuclei templates updated." \
    || warn "Could not update templates - run 'nuclei -update-templates' later."
else
  warn "nuclei not on PATH yet - run 'nuclei -update-templates' in a new terminal."
fi

# --- 3. Start MongoDB service -----------------------------------------------
step "Starting MongoDB service"
if brew services list 2>/dev/null | grep -q '^mongodb-community.*started'; then
  ok "MongoDB service already running."
else
  brew services start mongodb-community >/dev/null 2>&1 \
    && ok "MongoDB service started (auto-starts on login)." \
    || warn "Could not start MongoDB via brew services - start it manually."
fi

# --- 4. Detect ZAP launcher -------------------------------------------------
step "Locating ZAP"
ZAP_PATH=""
for c in \
  "/Applications/ZAP.app/Contents/Java/zap.sh" \
  "$HOME/Applications/ZAP.app/Contents/Java/zap.sh"; do
  if [ -f "$c" ]; then ZAP_PATH="$c"; break; fi
done
if [ -n "$ZAP_PATH" ]; then
  ok "ZAP launcher: $ZAP_PATH"
else
  warn "ZAP.app launcher not found; set ZAP_PATH in .env manually after install."
fi

# --- 5. App setup (npm install + build) -------------------------------------
step "Setting up the NVMS app in: $REPO_DIR"
if [ ! -f "$REPO_DIR/package.json" ]; then
  warn "No package.json in $REPO_DIR. Pass the repo path: ./setup-macos.sh /path/to/nvms"
else
  ( cd "$REPO_DIR" && echo "  -> npm install" && npm install )
  if ( cd "$REPO_DIR" && node -e "process.exit(require('./package.json').scripts.build?0:1)" ); then
    ( cd "$REPO_DIR" && echo "  -> npm run build (frontend)" && npm run build ) \
      || warn "Frontend build failed - you can still run 'npm start' for development."
  fi
fi

# --- 6. Create .env at repo root (do not overwrite) -------------------------
step "Creating .env"
ENV_FILE="$REPO_DIR/.env"
if [ -f "$ENV_FILE" ]; then
  warn ".env already exists at $ENV_FILE - leaving it untouched."
else
  JWT_SECRET="$(openssl rand -base64 48 | tr -d '\n')"
  {
    echo "# Auto-generated by setup-macos.sh"
    echo "MONGO_URI=mongodb://127.0.0.1:27017/cyberguard"
    echo "JWT_SECRET=$JWT_SECRET"
    echo "DEBUG=false"
    echo ""
    echo "# Scanner tools resolve from PATH on macOS - leave blank."
    echo "NMAP_PATH="
    echo "FFUF_PATH="
    echo "NUCLEI_PATH="
    echo ""
    echo "# OWASP ZAP (ZAP.app launcher)."
    echo "ZAP_PATH=$ZAP_PATH"
    echo "ZAP_HOST=127.0.0.1"
    echo "ZAP_PORT=8080"
    echo "ZAP_API_KEY="
    echo "FFUF_WORDLIST="
  } > "$ENV_FILE"
  ok "Created .env at $ENV_FILE (random JWT_SECRET generated)."
fi
# Fill in secrets that are still empty, such as the key the app uses to talk to ZAP.
( cd "$REPO_DIR" && npm run setup ) || warn "Run 'npm run setup' in the project folder to finish .env."

# --- done -------------------------------------------------------------------
MISSING=""
for t in node nmap nuclei ffuf mongod; do
  command -v "$t" >/dev/null 2>&1 || MISSING="$MISSING $t"
done
[ -n "$ZAP_PATH" ] || MISSING="$MISSING ZAP"
if [ -n "$MISSING" ]; then
  step "Finished, but something is missing"
  warn "Not installed:$MISSING. Check the messages above, then run this script again."
else
  step "Installation complete"
  ok "Installed: node, nmap, nuclei, ffuf, mongodb-community, OWASP ZAP."
fi
cat <<EOF

Start NVMS from the repo root:
    cd "$REPO_DIR"
    npm start

IMPORTANT macOS notes:
  - Full nmap scans (-sS SYN scan, -O OS detection) require root on macOS.
    If a scan returns empty or errors on permissions, run the backend with sudo,
    e.g.:  sudo npm run start:backend
  - First Nuclei run: fetch templates with  'nuclei -update-templates'.
  - This scans whatever network THIS Mac is on - exactly the point of not using
    Docker (Docker Desktop on macOS can't reach the real LAN for raw scans).

Verify the tools:
    nmap --version
    nuclei -version
    ffuf -V
    mongod --version
EOF
