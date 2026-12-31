export const colors = {
  background: '#0D0D1A', surface: '#13131F', elevated: '#1A1A2E',
  border: '#252538', cyan: '#00D4FF', cyanSoft: 'rgba(0,212,255,0.11)',
  text: '#F5F0E8', secondary: '#B0AABA', muted: '#8C8CA0',
  success: '#3ECF8E', error: '#F87171', warning: '#FB923C',
};

export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://www.saviours.pro').replace(/\/$/, '');
