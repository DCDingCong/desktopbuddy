import { app, BrowserWindow, Menu, Tray } from 'electron';

let tray: Tray | null = null;

export function createPetTray(
  window: BrowserWindow,
  resetPosition: () => void,
  openSettings: () => void,
  iconPath: string
) {
  tray = new Tray(iconPath);
  tray.setToolTip('Desktop Buddy');

  const updateMenu = () => {
    const visible = window.isVisible();
    tray?.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: visible ? '隐藏小宠物' : '显示小宠物',
          click: () => {
            if (window.isVisible()) {
              window.hide();
            } else {
              window.showInactive();
            }
            updateMenu();
          }
        },
        {
          label: '重置到右下角',
          click: () => {
            resetPosition();
            window.showInactive();
            updateMenu();
          }
        },
        {
          label: '设置',
          click: () => {
            openSettings();
            updateMenu();
          }
        },
        { type: 'separator' },
        {
          label: '退出',
          click: () => {
            app.quit();
          }
        }
      ])
    );
  };

  tray.on('click', () => {
    if (window.isVisible()) {
      window.hide();
    } else {
      window.showInactive();
    }
    updateMenu();
  });

  window.on('show', updateMenu);
  window.on('hide', updateMenu);
  updateMenu();

  return tray;
}
