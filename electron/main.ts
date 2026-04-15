import { app, BrowserWindow, ipcMain } from 'electron';
import fs from 'fs';
import path from 'path';
import { LCUConnector } from './services/lcu/connector';
import { ChampSelectHandler } from './services/lcu/champ-select';
import { Recommender } from './services/recommendation/recommender';

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

let mainWindow: BrowserWindow | null = null;
let lcuConnector: LCUConnector | null = null;
let champSelectHandler: ChampSelectHandler | null = null;
let recommender: Recommender | null = null;
let currentPatch = '16.7.1';

function resolveDatabaseRoot(): string {
  const possiblePaths = [
    path.join(process.resourcesPath, 'database'),
    path.join(process.cwd(), 'database'),
    path.join(process.cwd(), '..', 'database'),
    path.join(__dirname, '..', 'database'),
    path.resolve('database')
  ];

  for (const candidate of possiblePaths) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return possiblePaths[0];
}

function resolveLatestPatch(): string {
  const databaseRoot = resolveDatabaseRoot();

  try {
    const patchDirectories = fs
      .readdirSync(databaseRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && /^\d+\.\d+\.\d+$/.test(entry.name))
      .map((entry) => entry.name)
      .sort((left, right) => right.localeCompare(left, undefined, { numeric: true }));

    if (patchDirectories.length > 0) {
      return patchDirectories[0];
    }
  } catch (error) {
    console.error('[Main] Failed to resolve patch from database:', error);
  }

  return currentPatch;
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1200,
    minHeight: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false
    },
    title: 'LOL Draft Recommender',
    icon: path.join(__dirname, '../build/icon.ico'),
    show: false
  });

  if (isDev) {
    mainWindow.webContents.openDevTools();
  }

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    lcuConnector?.disconnect();
    lcuConnector = null;
    champSelectHandler = null;
  });
}

async function initLCU(): Promise<void> {
  try {
    lcuConnector = new LCUConnector();

    lcuConnector.on('connected', (credentials) => {
      console.log('[LCU] Connected:', credentials.port);
      mainWindow?.webContents.send('lcu-status', { status: 'connected', port: credentials.port });

      champSelectHandler = new ChampSelectHandler(lcuConnector!);

      champSelectHandler.on('champ-select-started', (data) => {
        mainWindow?.webContents.send('champ-select-started', data);
      });

      champSelectHandler.on('champ-select-ended', () => {
        mainWindow?.webContents.send('champ-select-ended');
      });

      champSelectHandler.on('pick-updated', (data) => {
        mainWindow?.webContents.send('pick-updated', data);
      });

      champSelectHandler.on('ban-updated', (data) => {
        mainWindow?.webContents.send('ban-updated', data);
      });

      champSelectHandler.on('phase-changed', (data) => {
        mainWindow?.webContents.send('phase-changed', data);
      });

      champSelectHandler.startMonitoring();
    });

    lcuConnector.on('disconnected', () => {
      console.log('[LCU] Disconnected');
      mainWindow?.webContents.send('lcu-status', { status: 'disconnected' });
      champSelectHandler?.stopMonitoring();
      champSelectHandler = null;
    });

    lcuConnector.on('error', (error) => {
      console.error('[LCU] Error:', error);
      mainWindow?.webContents.send('lcu-status', { status: 'error', error: error.message });
    });

    await lcuConnector.connect();
  } catch (error) {
    console.error('[LCU] Failed to initialize:', error);
    mainWindow?.webContents.send('lcu-status', {
      status: 'error',
      error: 'Failed to connect to the League Client. Make sure the client is running.'
    });

    setTimeout(() => {
      if (lcuConnector?.isConnected() === false) {
        initLCU();
      }
    }, 10000);
  }
}

function setupIPCHandlers(): void {
  ipcMain.handle('lcu-reconnect', async () => {
    try {
      if (lcuConnector) {
        await lcuConnector.disconnect();
      }

      await initLCU();
      return { success: true };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  ipcMain.handle('lcu-get-status', () => {
    return {
      connected: lcuConnector?.isConnected() || false
    };
  });

  ipcMain.handle('get-recommendations', async (_event, { draftState, selectedTier }) => {
    try {
      if (!recommender) {
        recommender = new Recommender();
        await recommender.initialize(currentPatch);
      }

      const recommendations = await recommender.generateRecommendations(draftState, selectedTier);
      return { success: true, recommendations };
    } catch (error) {
      console.error('[Main] Recommendation error:', error);
      return { success: false, error: (error as Error).message };
    }
  });

  ipcMain.handle('get-current-patch', () => {
    return { success: true, patch: currentPatch };
  });
}

app.whenReady().then(() => {
  currentPatch = resolveLatestPatch();
  createWindow();
  setupIPCHandlers();
  initLCU();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    lcuConnector?.disconnect();
    app.quit();
  }
});

app.on('before-quit', () => {
  lcuConnector?.disconnect();
});
