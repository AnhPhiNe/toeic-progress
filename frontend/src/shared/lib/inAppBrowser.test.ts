import { describe, expect, it } from 'vitest';
import { detectInAppBrowser } from './inAppBrowser';

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.82 Mobile Safari/537.36';

describe('detectInAppBrowser', () => {
  it('recognises the social apps', () => {
    expect(detectInAppBrowser(`${IOS} Mobile/15E148 Barcelona 350.0.0.18.109 (iPhone14,5; iOS 17_5; en_US; en-US; scale=3.00; 1170x2532; 637232358)`)).toBe('Threads');
    expect(detectInAppBrowser(`${IOS} Mobile/15E148 Instagram 320.0.1.17.109 (iPhone14,5; iOS 17_5; en_US; en-US; scale=3.00; 1170x2532; 567067343)`)).toBe('Instagram');
    expect(detectInAppBrowser(`${IOS} Mobile/15E148 [FBAN/FBIOS;FBAV/450.0.0.38.108;FBBV/564431005;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.5;FBSS/3;FBID/phone;FBLC/vi_VN]`)).toBe('Facebook');
    expect(detectInAppBrowser(`${ANDROID} [FB_IAB/FB4A;FBAV/460.0.0.45.108;]`)).toBe('Facebook');
    expect(detectInAppBrowser(`${IOS} Mobile/15E148 [FBAN/MessengerForiOS;FBAV/450.0.0.38.108;FBSN/iOS;FBLC/vi_VN]`)).toBe('Messenger');
    expect(detectInAppBrowser(`${ANDROID} Zalo/24.05.1 ZaloTheme/light ZaloLanguage/vi`)).toBe('Zalo');
    expect(detectInAppBrowser(`${ANDROID} musical_ly_2023105030 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/31.5.3 ByteLocale/vi-VN`)).toBe('TikTok');
    expect(detectInAppBrowser(`${IOS} Mobile/15E148 Safari Line/13.8.0`)).toBe('Line');
  });

  it('leaves ordinary browsers alone', () => {
    expect(detectInAppBrowser(`${IOS} Version/17.5 Mobile/15E148 Safari/604.1`)).toBeNull();
    expect(detectInAppBrowser(`${ANDROID}`)).toBeNull();
    expect(detectInAppBrowser('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0')).toBeNull();
    expect(detectInAppBrowser('')).toBeNull();
  });
});
