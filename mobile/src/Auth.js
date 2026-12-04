import React, { useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { origin, post, session } from './api';
import { Button, Field, Heading, Hint, ui } from './ui';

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
    setOtpAt(Date.now()); setSent(true); setNotice('Check your inbox for the six-digit code.');
  }
  async function doWork(action) {
    if (busy) return;
    setBusy(true); setError('');
    try { await action(); } catch (error) { setError(error.message || 'Something went wrong. Try again.'); }
    finally { setBusy(false); }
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
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[ui.stack, { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 15 }]}>
    <View style={{ marginBottom: 8, gap: 8 }}>
      <Image source={require('../assets/icon.png')} style={{ height: 68, width: 68, borderRadius: 18, marginBottom: 12 }} />
      <Text style={ui.eyebrow}>YOUR PEOPLE, ONE TAP AWAY</Text>
      <Heading>{mode === 'in' ? 'Welcome to We Talk' : mode === 'up' ? 'Create an account' : 'Reset your password'}</Heading>
      <Hint>{mode === 'reset' ? 'We will email you a link to set a new password.' : 'Private conversations with the people you know.'}</Hint>
    </View>
    {mode === 'up' && <Field placeholder="Name" value={name} onChangeText={setName} editable={!busy && !sent} autoComplete="name" maxLength={100} />}
    <Field placeholder="Email address" value={email} onChangeText={setEmail} editable={!busy && !sent} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
    {mode !== 'reset' && <Field placeholder="Password" value={password} onChangeText={setPassword} editable={!busy && !sent} secureTextEntry autoCapitalize="none" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} />}
    {sent && <Field placeholder="Six-digit email code" value={code} onChangeText={setCode} maxLength={6} keyboardType="number-pad" autoComplete="sms-otp" />}
    {!!error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
    {!!notice && <Text accessibilityLiveRegion="polite" style={ui.note}>{notice}</Text>}
    <Button title={busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : mode === 'reset' ? 'Send reset link' : sent ? 'Verify and create account' : 'Send email code'} onPress={submit} disabled={busy} />
    {sent && <Button quiet title="Resend code" disabled={busy} onPress={() => doWork(sendOtp)} />}
    <Button quiet title={mode === 'in' ? 'Create an account' : 'Back to sign in'} disabled={busy} onPress={() => change(mode === 'in' ? 'up' : 'in')} />
    {mode === 'in' && <Button quiet title="Forgot password?" disabled={busy} onPress={() => change('reset')} />}
  </ScrollView>;
}
