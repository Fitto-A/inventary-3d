import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { PrintedHero } from '../components/PrintedHero';
import { Button, Card, ErrorText, Input, useTheme } from '../components/ui';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';

export default function Login() {
  const { styles } = useTheme();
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
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <PrintedHero />
        <View style={{ padding: 24, gap: 16 }}>
          <View>
            <Text style={styles.title}>Ingresá a tu cuenta</Text>
            <Text style={[styles.muted, { marginTop: 2 }]}>Con el email y la contraseña del panel web.</Text>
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
          <Text style={[styles.muted, { textAlign: 'center' }]}>Las cuentas y los negocios se crean desde el panel web.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
