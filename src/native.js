// Native bridge: exposes window.NativeBridge to the web app.
// Every call is wrapped so a plugin problem can never break the app itself.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const isNative = Capacitor.isNativePlatform();
const StepCounter = registerPlugin('StepCounter');
const CHANNEL_ID = 'oneday_reminders';

const THEME_BARS = {
  dark:   { color: '#060911', style: Style.Dark },
  amoled: { color: '#000000', style: Style.Dark },
  light:  { color: '#F5F1E8', style: Style.Light }
};

const NativeBridge = {
  isNative,

  async notifPermission() {
    const r = await LocalNotifications.checkPermissions();
    if (r.display === 'granted') return 'granted';
    if (r.display === 'denied') return 'denied';
    return 'prompt';
  },

  async requestNotifPermission() {
    const r = await LocalNotifications.requestPermissions();
    return r.display === 'granted';
  },

  async scheduleAll(plan) {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications && pending.notifications.length) {
      await LocalNotifications.cancel({ notifications: pending.notifications.map(n => ({ id: n.id })) });
    }
    const list = plan.map(p => ({
      id: p.id,
      title: p.title,
      body: p.body,
      channelId: CHANNEL_ID,
      schedule: { at: new Date(p.at), allowWhileIdle: true }
    }));
    if (list.length) await LocalNotifications.schedule({ notifications: list });
  },

  async saveAndShare(filename, text, mime) {
    await Filesystem.writeFile({ path: filename, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    const { uri } = await Filesystem.getUri({ path: filename, directory: Directory.Cache });
    await Share.share({ title: filename, dialogTitle: 'Save or share', url: uri });
  },

  async shareText(title, text) {
    await Share.share({ title, text, dialogTitle: 'Share challenge' });
  },

  steps: {
    async hasPermission() { const r = await StepCounter.hasPermission(); return !!r.granted; },
    async request() { const r = await StepCounter.askPermission(); return !!r.granted; },
    async read() { return await StepCounter.read(); }
  },

  setTheme(t) {
    if (!isNative) return;
    const cfg = THEME_BARS[t] || THEME_BARS.dark;
    StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
    StatusBar.setBackgroundColor({ color: cfg.color }).catch(() => {});
    StatusBar.setStyle({ style: cfg.style }).catch(() => {});
  }
};

window.NativeBridge = NativeBridge;

if (isNative) {
  try {
    LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Daily reminders',
      description: 'Morning, evening and task reminders',
      importance: 4,
      visibility: 1,
      vibration: true
    }).catch(() => {});

    App.addListener('backButton', () => {
      let handled = false;
      try { handled = !!(window.__oneDayBack && window.__oneDayBack()); } catch (e) { handled = false; }
      if (!handled) App.exitApp();
    });

    App.addListener('appStateChange', state => {
      if (state && state.isActive) window.dispatchEvent(new Event('oneday:resume'));
    });
  } catch (e) { console.warn('Native init failed', e); }
}
