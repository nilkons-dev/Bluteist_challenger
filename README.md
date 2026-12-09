# ONE DAY — Android অ্যাপ (GitHub দিয়ে APK)

## APK বানানোর ধাপ
1. GitHub-এ নতুন repository খুলুন (যেমন `oneday-android`)।
2. এই ফোল্ডারের **সব ফাইল** (লুকানো `.github` ফোল্ডারসহ) repository-তে আপলোড/push করুন, branch = `main`।
3. Repository-র **Actions** ট্যাবে যান → **Build Android APK** চলবে (৫–১০ মিনিট)। না চললে "Run workflow" চাপুন।
4. শেষ হলে ওই run-এর নিচে **Artifacts → ONE-DAY-apk** ডাউনলোড করুন, zip খুলে `app-debug.apk` ফোনে ইনস্টল করুন (Unknown sources অনুমতি দিতে হবে)।

## ফোল্ডার গঠন
- `src/index.html` — পুরো অ্যাপ (UI + লজিক)
- `src/native.js` — Android ফিচার ব্রিজ (নোটিফিকেশন, ফাইল শেয়ার, ব্যাক বোতাম, স্ট্যাটাস বার)
- `scripts/build-web.mjs` — ওয়েব অংশ + ফন্ট অফলাইন বান্ডল
- `scripts/patch-android.mjs` — পারমিশন, আইকন, স্প্ল্যাশ, পোর্ট্রেট লক
- `.github/workflows/build-apk.yml` — অটো APK বিল্ড

## UI/লজিক বদলাতে চাইলে
শুধু `src/index.html` এডিট করে push করুন — APK আবার বিল্ড হবে।

## নোট
- ডেটা ফোনের ভেতরেই থাকে (অফলাইন)। অ্যাপ আনইনস্টল করলে ডেটা মুছে যায়, তাই Manage → Backup ব্যবহার করুন।
- রিমাইন্ডার প্রতিবার অ্যাপ খুললে/টাস্ক বদলালে পরবর্তী ১০ দিনের জন্য নতুন করে সেট হয়।
- অ্যাপ আইডি: `com.oneday.habits` (`capacitor.config.json`-এ বদলানো যায়)।
