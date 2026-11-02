import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Button, Card, colors, ErrorText, Input, styles } from '../components/ui';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';

export default function Login() {
  const { session } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (session) return <Redirect href="/" />;

  const signIn = async () => {
    setLoading(true);
    setError(null);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (err) setError('Email o contraseña incorrectos');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.screen, { justifyContent: 'center', padding: 24 }]}>
      <View style={{ alignItems: 'center', marginBottom: 24 }}>
        <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 24, fontWeight: '800' }}>3D</Text>
        </View>
        <Text style={[styles.title, { marginTop: 12 }]}>Inventario 3D</Text>
        <Text style={styles.muted}>Ingresá con tu cuenta del panel</Text>
      </View>
      <Card style={{ gap: 12 }}>
        <View>
          <Text style={styles.label}>Email</Text>
          <Input value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        </View>
        <View>
          <Text style={styles.label}>Contraseña</Text>
          <Input value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" onSubmitEditing={signIn} />
        </View>
        <ErrorText error={error} />
        <Button title="Ingresar" onPress={signIn} loading={loading} disabled={!email || !password} />
      </Card>
      <Text style={[styles.muted, { textAlign: 'center', marginTop: 16 }]}>
        Las cuentas y los negocios se crean desde el panel web.
      </Text>
    </KeyboardAvoidingView>
  );
}
