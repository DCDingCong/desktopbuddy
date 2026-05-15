import type { DesktopPetApi } from './desktopPetApi';

declare global {
  interface Window {
    desktopPet?: DesktopPetApi;
  }
}

export {};
