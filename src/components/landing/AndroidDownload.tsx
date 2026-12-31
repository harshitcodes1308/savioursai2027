import { ANDROID_PREVIEW } from "@/lib/android-release";
import styles from "./AndroidDownload.module.css";

export function AndroidDownloadBanner() {
  return (
    <a className={styles.banner} href="#android-app">
      <span className={styles.bannerBadge}>ANDROID EARLY ACCESS</span>
      <span className={styles.bannerText}>{ANDROID_PREVIEW.url ? "Saviours AI is ready for your phone." : "Saviours AI is coming to your phone."}</span>
      <span className={styles.bannerAction}>{ANDROID_PREVIEW.url ? "Get the APK" : "See the preview"} ↗</span>
    </a>
  );
}

export default function AndroidDownload() {
  return (
    <section id="android-app" className={styles.section} aria-labelledby="android-title">
      <div className={styles.inner}>
        <div className={styles.copy}>
          <div className={styles.kicker}>● &nbsp; SAVIOURS AI FOR ANDROID</div>
          <h2 id="android-title">Study wherever you are.</h2>
          <p className={styles.intro}>Your study plan, practice, Sidekick library, and focus sessions in an Android app made for Saviours students.</p>
          <div className={styles.points}>
            <span>Built for ICSE Class 10</span><span>Same Saviours account</span><span>Early access preview</span>
          </div>
          {ANDROID_PREVIEW.url ? (
            <a className={styles.download} href={ANDROID_PREVIEW.url} download>↓ &nbsp; Download Android APK</a>
          ) : (
            <span className={styles.pending}>APK is being prepared</span>
          )}
          <p className={styles.finePrint}>Version {ANDROID_PREVIEW.version} · Android preview · Download to your phone and open the APK to install.</p>
        </div>
        <div className={styles.visual} aria-hidden="true">
          <div className={styles.phone}>
            <div className={styles.phoneTop}><span>9:41</span><span>▮▮ ●</span></div>
            <div className={styles.phoneBrand}><img src="/brand/logo-mark.svg" alt="" /><span>SAVIOURS AI</span></div>
            <div className={styles.phoneSmall}>YOUR STUDY HOME</div>
            <div className={styles.phoneTitle}>Make today count.</div>
            {[["01", "Today", "Your next study task"], ["02", "Practice", "Train for exam day"], ["03", "Library", "Learn, revise, repeat"], ["04", "Focus", "One session at a time"]].map(([n, title, description]) => (
              <div className={styles.phoneCard} key={n}><span>{n}</span><div><strong>{title}</strong><small>{description}</small></div><b>›</b></div>
            ))}
            <div className={styles.phoneNav}><span>Today</span><span>Practice</span><span>Library</span><span>Profile</span></div>
          </div>
        </div>
      </div>
    </section>
  );
}
