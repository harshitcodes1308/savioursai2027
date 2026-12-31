# Saviours AI Android launch plan

## Decision and current state

Keep one repository. `apps/mobile/` is an Expo / React Native Android app; the current Next.js app remains the web product, API, and Prisma/Neon backend. The root web build and deployment paths stay unchanged. Share product contracts, permissions, and design tokens, not browser components. The Android app uses native screens and shared server data; no site embed or WebView is part of the app.

The Android package is `com.savioursai.app`, linked to the Saviours AI Expo project. Confirm this identity before the first Play upload; Play app identity cannot be casually renamed afterward. The app uses the existing navy `#0D0D1A`, cyan `#00D4FF`, cream `#F5F0E8`, and owl mark.

## Native preview implemented

The app has native onboarding and sign-in, a study dashboard, planner, custom and competency tests, numerical practice, Flip the Question, Study Flow, Sidekick PDF reader, video lectures, ChronoScroll, Guess Papers, focus timer, Monthly Mission, Pre-Board 60 overview, Pre-Board Ready, activity, profile, account deletion, and native Razorpay checkout for the website-distributed APK. It uses the existing account and database through authenticated APIs. External browser use is limited to Google sign-in and external content such as YouTube and policies; the product screens are React Native. A hamburger sidebar now follows the website's live HOME, FREE/PLAN, STUDY, PRACTICE, and ACCOUNT categories with exact feature labels; each feature opens as its own native screen. The Dashboard also explains the tools in grouped cards. New accounts see a native welcome, student stories, details, plan choice, and ready screen.

The APK is an early access build. The Monthly Mission checklist is stored on the device, as on the website. Deeper Pre-Board 60 phases and the full set of web analytics views still need native work. Play Console distribution is a separate milestone and must use compliant Play Billing for digital purchases.

## Product to ship

### Native navigation

| Space | First release |
|---|---|
| Today | Study plan, next task, preparation summary, progress |
| Practice | Competency practice, custom tests, guess papers, free-preview limits |
| Library | Study Flow, video lectures, Sidekick e-book reader, ChronoScroll |
| Focus | Pomodoro, Deep Focus 45, session completion and history |
| Profile | Account, plan and entitlements, preferences, help, account deletion |

Only show features enabled in `src/lib/featureFlags.ts`. Do not put hidden tools in the app navigation or sales copy. Retain the same Free, Pro, and Bundle entitlements across web and Android. The mobile experience should be built screen by screen; opening the website inside a WebView is not the release architecture.

### Onboarding

Keep the owl, voice, and colors of the web onboarding, but use three user-controlled steps: value/plan, sign-in or account creation, and study setup. Do not use timed videos or a fixed countdown to boards. Name and phone should have clear reasons and validation. A returning web user signs into the same account and sees the same purchases and saved progress.

## Build sequence and acceptance gates

1. **Identity and API contract.** Add mobile-safe authentication to the server. Protected tRPC currently reads only the `auth-token` cookie via `src/server/trpc.ts` and `src/lib/auth.ts`; a native client needs short-lived access credentials, secure refresh/revocation, and server-side entitlement checks. Keep JWT signing keys and database access on the server. Implement Google sign-in with a mobile OAuth flow and server-side verification; do not reuse the web cookie redirect as if it were native login. Add `/me`, feature-capabilities, and account lifecycle contract tests.
2. **Native core.** Build Today, Practice, Library, Focus, Profile from the same server data used by web. Start with one full vertical flow: sign in → Today → one competency test → saved result. Then connect planner, custom tests, focus, Study Flow, and the e-book reader. Keep server preview limits and purchases authoritative. Move any required progress that currently lives only in browser `localStorage` to the account so devices agree.
3. **Payments.** The website-distributed APK uses the native Razorpay SDK and server verification to grant existing Pro, e-book, and Bundle entitlements. A future Play Store build needs Google Play Billing one-time products unless an applicable Play program explicitly permits another method. Verify Play purchase tokens on the server, acknowledge purchases, support restore, and handle refunds/revocations before uploading to Play. Do not upload the direct APK checkout build to Play.
4. **Trust and quality.** Add in-app and web account-deletion request paths, update the privacy policy to match actual Android SDKs and payment flow, collect the minimum data needed, and fill Play Data safety accurately. Test keyboard, safe areas, font scaling, low bandwidth, offline/error states, interrupted focus sessions, and purchase recovery on real Android devices.
5. **Direct APK preview.** Build a signed Android APK with the EAS `preview` profile, verify its checksum and install it on a real phone. Publish the verified file through the landing page's Android banner and download section, with the preview status and known gaps stated clearly. Keep the production API URL configured for builds distributed from the public website.
6. **Play release.** Set up Play Console app, Play App Signing, store listing/screenshots, content rating, target audience declaration, review credentials, closed testing if the account requires it, and Android App Bundle build. Run internal testing first, then staged production rollout. Set `NEXT_PUBLIC_ANDROID_PLAY_URL` to the live Play listing URL so the landing hero can offer the Play version.

## Play requirements to check at release

- [Google Play Payments policy](https://support.google.com/googleplay/android-developer/answer/9858738) and [Play Billing integration](https://developer.android.com/google/play/billing/integrate): digital goods sold inside the Play app require compliant billing and server verification.
- [Target API level](https://support.google.com/googleplay/android-developer/answer/11926878): new phone apps submitted from 31 August 2026 target API 36 or higher. Verify the Expo build output against the active rule before upload.
- [App Bundle requirement](https://support.google.com/googleplay/android-developer/answer/9844679): ship an AAB for a new app.
- [Closed-testing requirement](https://support.google.com/googleplay/android-developer/answer/14151465): newly created personal developer accounts may need 12 opted-in testers for 14 continuous days before production access.
- [Data safety](https://support.google.com/googleplay/android-developer/answer/10787469), [privacy policy](https://support.google.com/googleplay/android-developer/answer/10144311), [account deletion](https://support.google.com/googleplay/android-developer/answer/13327111), [review access](https://support.google.com/googleplay/android-developer/answer/15748846), and [target audience](https://support.google.com/googleplay/android-developer/answer/9867159) are listing gates. This is a Class 10 student product, so age targeting and Families applicability need deliberate review.

## Repository map

```text
apps/mobile/                 Android Expo project (independent package and lockfile)
src/app/                     Next.js website and API routes
src/server/                  tRPC procedures and context
src/lib/featureFlags.ts      Web feature availability source
prisma/                      Shared users, study data, and entitlements
docs/android-launch-plan.md  Mobile build and release contract
```

From `apps/mobile`, run `npm install`, `npm run typecheck`, and `npm run android`. A native Android APK requires `eas build --platform android --profile preview`; Expo Go cannot run the native PDF reader. Run the existing web commands from the repository root. `EXPO_PUBLIC_API_URL` can override the production API base for local development builds.

## Decisions and access needed for Play submission

- Play Console account type and access, to determine the closed-test gate and upload the app.
- Confirm `com.savioursai.app` and the public Play listing name.
- Final support email, privacy URL, audience/age declaration, screenshots, and reviewer accounts. These can be prepared during development, before submission.
