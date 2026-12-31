import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Delete your account — Saviours AI' };

export default function DeleteAccountPage() {
  return <main style={{ minHeight: '100vh', background: '#0D0D1A', color: '#F5F0E8', padding: '72px 24px', fontFamily: 'Arial, sans-serif' }}>
    <div style={{ maxWidth: 640, margin: '0 auto' }}>
      <Link href="/" style={{ color: '#00D4FF', textDecoration: 'none', fontSize: 14 }}>← Saviours AI</Link>
      <div style={{ marginTop: 35, padding: '32px clamp(20px, 5vw, 40px)', background: '#13131F', border: '1px solid #252538', borderRadius: 20 }}>
        <p style={{ color: '#00D4FF', fontSize: 11, fontWeight: 800, letterSpacing: 2, marginTop: 0 }}>ACCOUNT CONTROL</p>
        <h1 style={{ fontSize: 'clamp(29px, 6vw, 42px)', lineHeight: 1.1, margin: '12px 0 18px' }}>Delete your Saviours AI account</h1>
        <p style={{ color: '#B0AABA', lineHeight: 1.7 }}>In the Android app, open <strong style={{ color: '#F5F0E8' }}>Profile → Delete my account</strong> to delete your account directly.</p>
        <p style={{ color: '#B0AABA', lineHeight: 1.7 }}>You can also request deletion without the app. Email us from the address on your Saviours AI account. Use “Delete my Saviours AI account” as the subject. We will verify ownership before processing the request.</p>
        <a href="mailto:care.savioursai@gmail.com?subject=Delete%20my%20Saviours%20AI%20account" style={{ display: 'inline-block', marginTop: 12, padding: '14px 19px', background: '#00D4FF', color: '#0D0D1A', borderRadius: 10, textDecoration: 'none', fontWeight: 800 }}>Request account deletion</a>
        <p style={{ color: '#B0AABA', lineHeight: 1.7, fontSize: 13, marginTop: 26 }}>Deleting your account removes your profile and account-linked study data, including plans, test history, and focus sessions. Payment records held by payment providers may remain where required by law.</p>
      </div>
      <p style={{ color: '#B0AABA', fontSize: 13, marginTop: 24 }}>Need help? <a href="mailto:care.savioursai@gmail.com" style={{ color: '#00D4FF' }}>care.savioursai@gmail.com</a></p>
    </div>
  </main>;
}
