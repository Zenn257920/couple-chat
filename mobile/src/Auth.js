import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { origin, post, session } from './api';
import { Brand, Button, Field, Heading, Hint, ui } from './ui';

export function Auth({ onLogin, initialError }) {
  const [mode, setMode] = useState('in');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(initialError || '');
  const [busy, setBusy] = useState(false);
  const [otpAt, setOtpAt] = useState(0);
  const [now, setNow] = useState(Date.now);
  const busyRef = useRef(false);
  useEffect(() => {
    if (!sent) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sent]);
  const seconds = Math.max(0, Math.ceil((otpAt + 600_000 - now) / 1000));
  const resendIn = Math.max(0, Math.ceil((otpAt + 60_000 - now) / 1000));
  function change(next) {
    setMode(next); setSent(false); setCode(''); setNotice(''); setError(''); setPassword(''); setOtpAt(0);
  }
  const cleanEmail = email.trim();
  function validateEmail() {
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) throw new Error('Enter a valid email address.');
  }
  async function sendOtp() {
    validateEmail();
    if (sent && Date.now() < otpAt + 60_000) throw new Error('Wait a minute before requesting another code.');
    await post('/api/auth/send-signup-otp', { email: cleanEmail }, { auth: false });
    setOtpAt(Date.now()); setNow(Date.now()); setSent(true); setNotice('');
  }
  async function doWork(action) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError('');
    try { await action(); } catch (error) { setError(error.message || 'Something went wrong. Try again.'); }
    finally { busyRef.current = false; setBusy(false); }
  }
  function submit() {
    return doWork(async () => {
      setNotice(''); validateEmail();
      if (mode === 'reset') {
        await post('/api/auth/request-password-reset', { email: cleanEmail, redirectTo: origin + '/reset-password' }, { auth: false });
        return setNotice('If that address has an account, it will receive a password reset link.');
      }
      if (!password || (mode === 'up' && password.length < 8)) throw new Error(mode === 'up' ? 'Choose a password of at least eight characters.' : 'Enter your password.');
      if (mode === 'up') {
        if (!sent) return sendOtp();
        if (!/^\d{6}$/.test(code.trim())) throw new Error('Enter the six-digit code.');
        await post('/api/auth/verify-signup-otp', { email: cleanEmail, otp: code.trim() }, { auth: false });
        await post('/api/auth/sign-up/email', { name: name.trim() || cleanEmail, email: cleanEmail, password }, { auth: false });
        change('in'); setNotice('Account created. Sign in to start chatting.');
        return;
      }
      await post('/api/auth/sign-in/email', { email: cleanEmail, password }, { auth: false, updateSession: true });
      const user = await session();
      if (!user) throw new Error('Your session did not start. Please try again.');
      setPassword(''); onLogin(user);
    });
  }
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 26 }}>
    <View style={{ width: '100%', maxWidth: 390, alignSelf: 'center', gap: 13 }}>
      <View style={{ alignItems: 'center', gap: 6, marginBottom: 3 }}>
        <View style={{ marginBottom: 11 }}><Brand /></View>
        <Heading>{mode === 'reset' ? 'Forgot password?' : 'We Talk'}</Heading>
        <Hint style={{ textAlign: 'center' }}>{mode === 'reset'
          ? 'Enter your email and we will send you a link to choose a new password.'
          : sent ? 'We sent a 6-digit code to ' + cleanEmail + '. Enter it below to verify your email.'
          : 'Chat with your friends, one-to-one or in groups.'}</Hint>
        {mode !== 'reset' && !sent && <Hint style={{ textAlign: 'center' }}>{mode === 'up' ? 'Create your account to get started.' : 'Sign in to continue.'}</Hint>}
      </View>
      {!sent && <>
        {mode === 'up' && <Labeled label="Your name" placeholder="What should friends call you?" value={name} onChangeText={setName} editable={!busy} autoComplete="name" maxLength={100} />}
        <Labeled label="Email" placeholder="you@example.com" value={email} onChangeText={setEmail} editable={!busy} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        {mode !== 'reset' && <Labeled label="Password" placeholder="At least 8 characters" value={password} onChangeText={setPassword} editable={!busy} secureTextEntry autoCapitalize="none" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />}
      </>}
      {sent && <>
        <Labeled label="Verification code" placeholder="123456" value={code} onChangeText={value => setCode(value.replace(/[^0-9]/g, '').slice(0, 6))} style={{ textAlign: 'center', fontWeight: '800', fontSize: 23, letterSpacing: 8 }} maxLength={6} keyboardType="number-pad" autoComplete="sms-otp" />
        <Hint style={{ textAlign: 'center' }}>{seconds ? 'Code expires in ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : 'This code has expired. Request a new one below.'}</Hint>
      </>}
      {mode === 'in' && <Button ghost title="Forgot password?" style={{ alignSelf: 'flex-end', marginTop: -8, marginBottom: -8 }} disabled={busy} onPress={() => change('reset')} />}
      {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
      {!!notice && <Text accessibilityLiveRegion="polite" style={ui.note}>{notice}</Text>}
      <Button title={busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : mode === 'reset' ? 'Send reset link' : sent ? 'Verify & create account' : 'Send verification code'} onPress={submit} disabled={busy || (sent && (!seconds || code.length !== 6))} style={{ minHeight: 51, marginTop: 3, elevation: 2 }} />
      {sent ? <View style={[ui.row, { justifyContent: 'space-between' }]}>
        <Button ghost title="Change email" disabled={busy} onPress={() => { setSent(false);setCode('');setError('');setNotice(''); }} />
        <Button ghost title={resendIn ? 'Resend in ' + resendIn + 's' : 'Resend code'} disabled={busy || resendIn > 0} onPress={() => doWork(sendOtp)} />
      </View> : <Button ghost title={mode === 'in' ? 'New here? Create an account' : mode === 'up' ? 'Already have an account? Sign in' : 'Remembered your password? Sign in'} disabled={busy} onPress={() => change(mode === 'in' ? 'up' : 'in')} />}
    </View>
  </ScrollView>;
}
function Labeled({ label, ...props }) {
  return <View><Text style={ui.fieldLabel}>{label}</Text><Field label={label} {...props} /></View>;
}
