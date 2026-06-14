export const INDEX_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Todo Tree - Connect Agent</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #0B0A0F;
      --card-bg: #15131C;
      --border: #3A334B;
      --text: #F8FAFC;
      --text-muted: #94A3B8;
      --primary: #7C3AED;
      --primary-hover: #6D28D9;
      --accent: #9333EA;
      --success: #10B981;
      --error: #EF4444;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      background-color: var(--bg);
      color: var(--text);
      font-family: 'Outfit', sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 20px;
    }
    .container {
      width: 100%;
      max-width: 520px;
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 32px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
    }
    h1 {
      font-size: 28px;
      font-weight: 600;
      margin-bottom: 8px;
      background: linear-gradient(135deg, #A78BFA, #EC4899);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      text-align: center;
    }
    .subtitle {
      color: var(--text-muted);
      text-align: center;
      font-size: 15px;
      margin-bottom: 32px;
    }
    .form-group {
      margin-bottom: 20px;
    }
    label {
      display: block;
      font-size: 14px;
      font-weight: 500;
      margin-bottom: 8px;
      color: var(--text);
    }
    input {
      width: 100%;
      padding: 12px 16px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #211E2A;
      color: var(--text);
      font-family: inherit;
      font-size: 15px;
      outline: none;
      transition: border-color 0.2s;
    }
    input:focus {
      border-color: var(--primary);
    }
    button {
      width: 100%;
      padding: 14px;
      border-radius: 8px;
      border: none;
      background: linear-gradient(135deg, var(--primary), var(--accent));
      color: white;
      font-size: 16px;
      font-weight: 600;
      cursor: pointer;
      transition: opacity 0.2s;
    }
    button:hover {
      opacity: 0.9;
    }
    .error-msg {
      color: var(--error);
      font-size: 14px;
      margin-top: 12px;
      text-align: center;
      display: none;
    }
    .hidden {
      display: none !important;
    }
    .connected-view {
      display: flex;
      flex-direction: column;
      gap: 24px;
    }
    .info-box {
      background: #211E2A;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 16px;
      font-size: 14px;
    }
    .info-box span {
      font-weight: 600;
      color: var(--success);
    }
    .copy-section {
      position: relative;
    }
    .copy-label {
      font-size: 13px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted);
      margin-bottom: 6px;
    }
    .code-block {
      background: #09080C;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 14px;
      font-family: monospace;
      font-size: 13px;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-all;
    }
    .copy-btn {
      margin-top: 8px;
      padding: 8px 12px;
      font-size: 13px;
      background: #3A334B;
      border-radius: 6px;
      cursor: pointer;
    }
    .btn-logout {
      background: transparent;
      border: 1px solid var(--error);
      color: var(--error);
      margin-top: 16px;
    }
    .btn-logout:hover {
      background: rgba(239, 68, 68, 0.1);
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>Todo Tree Agent Connector</h1>
    <div id="subtitle" class="subtitle">Connect your Todo Tree account to local & web AI agents</div>
    
    <div id="login-view">
      <div class="form-group">
        <label for="email">Email Address</label>
        <input type="email" id="email" placeholder="you@example.com">
      </div>
      <div class="form-group">
        <label for="password">Password</label>
        <input type="password" id="password" placeholder="••••••••">
      </div>
      <button id="login-btn" onclick="handleLogin()">Login and Generate URL</button>
      <div id="error-msg" class="error-msg"></div>
    </div>

    <div id="dashboard-view" class="connected-view hidden">
      <div class="info-box">
        Connected as: <span id="user-email"></span>
      </div>
      
      <div class="copy-section">
        <div class="copy-label">Connection URL</div>
        <div id="connection-url" class="code-block"></div>
        <button class="copy-btn" onclick="copyText('connection-url')">Copy URL</button>
      </div>

      <div class="copy-section">
        <div class="copy-label">Claude Desktop Config (config.json)</div>
        <div id="claude-config" class="code-block"></div>
        <button class="copy-btn" onclick="copyText('claude-config')">Copy Config</button>
      </div>

      <button class="btn-logout" onclick="handleLogout()">Logout</button>
    </div>
  </div>

  <script>
    const hostname = window.location.host;
    const protocol = window.location.protocol;
    
    function checkAuth() {
      const jwt = localStorage.getItem('todo-tree-jwt');
      const email = localStorage.getItem('todo-tree-email');
      if (jwt && email) {
        showDashboard(jwt, email);
      } else {
        showLogin();
      }
    }

    function showLogin() {
      document.getElementById('login-view').classList.remove('hidden');
      document.getElementById('dashboard-view').classList.add('hidden');
      document.getElementById('subtitle').classList.remove('hidden');
    }

    function showDashboard(jwt, email) {
      document.getElementById('login-view').classList.add('hidden');
      document.getElementById('dashboard-view').classList.remove('hidden');
      document.getElementById('subtitle').classList.add('hidden');
      document.getElementById('user-email').innerText = email;

      const connectionUrl = protocol + '//' + hostname + '/sse?token=' + encodeURIComponent(jwt);
      document.getElementById('connection-url').innerText = connectionUrl;

      const configObj = {
        mcpServers: {
          "todo-tree": {
            "url": connectionUrl
          }
        }
      };
      document.getElementById('claude-config').innerText = JSON.stringify(configObj, null, 2);
    }

    async function handleLogin() {
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      const errorDiv = document.getElementById('error-msg');
      const btn = document.getElementById('login-btn');

      if (!email || !password) {
        errorDiv.innerText = 'Please fill in all fields';
        errorDiv.style.display = 'block';
        return;
      }

      btn.disabled = true;
      btn.innerText = 'Authenticating...';
      errorDiv.style.display = 'none';

      try {
        const res = await fetch('/api/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Authentication failed');
        }

        localStorage.setItem('todo-tree-jwt', data.jwt);
        localStorage.setItem('todo-tree-email', data.user.email);
        showDashboard(data.jwt, data.user.email);
      } catch (err) {
        errorDiv.innerText = err.message;
        errorDiv.style.display = 'block';
      } finally {
        btn.disabled = false;
        btn.innerText = 'Login and Generate URL';
      }
    }

    function handleLogout() {
      localStorage.removeItem('todo-tree-jwt');
      localStorage.removeItem('todo-tree-email');
      showLogin();
    }

    function copyText(id) {
      const text = document.getElementById(id).innerText;
      navigator.clipboard.writeText(text).then(() => {
        alert('Copied to clipboard!');
      });
    }

    checkAuth();
  </script>
</body>
</html>
`;
