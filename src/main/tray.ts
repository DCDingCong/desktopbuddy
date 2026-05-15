import { app, BrowserWindow, Menu, Tray } from 'electron';
import type { PetSettings } from '../shared/types';

let tray: Tray | null = null;

export function createPetTray(
  window: BrowserWindow,
  resetPosition: () => void,
  openSettings: () => void,
  openAiChat: () => void,
  iconPath: string,
  getSettings: () => PetSettings,
  updateSettings: (next: Partial<PetSettings>) => PetSettings
) {
  tray = new Tray(iconPath);
  tray.setToolTip('Desktop Buddy');

  const updateMenu = () => {
    const visible = window.isVisible();
    const settings = getSettings();
    tray?.setContextMenu(
      Menu.buildFromTemplate([
        {
          label: visible ? '隐藏桌宠' : '显示桌宠',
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
          label: settings.clickThrough ? '关闭点击穿透' : '开启点击穿透',
          click: () => {
            updateSettings({ clickThrough: !settings.clickThrough });
            window.showInactive();
            updateMenu();
          }
        },
        {
          label: settings.launchAtLogin ? '关闭开机自启' : '开启开机自启',
          click: () => {
            updateSettings({ launchAtLogin: !settings.launchAtLogin });
            updateMenu();
          }
        },
        {
          label: '重置到当前屏幕右下角',
          click: () => {
            resetPosition();
            window.showInactive();
            updateMenu();
          }
        },
        {
          label: '问问它',
          click: () => {
            openAiChat();
            updateMenu();
          }
        },
        {
          label: '设置 / 主题调试',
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
