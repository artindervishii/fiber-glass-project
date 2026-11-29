import { LogOut } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppButton, ConfirmDialog, Screen, ScreenHeader, Text } from '@/components';
import { signOut, useCurrentUser } from '@/features/auth';

/** Profile tab. Phase A: identity and log out; settings rows follow with the profile feature. */
export function ProfileScreen() {
  const { t } = useTranslation('profile');
  const user = useCurrentUser();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const logOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
      setConfirmOpen(false);
    }
  };

  return (
    <Screen edges={['top']} header={<ScreenHeader title={t('title')} />}>
      {user ? <Text variant="headingH2">{user.displayName}</Text> : null}
      <AppButton
        label={t('logout.action')}
        icon={LogOut}
        variant="destructive-outline"
        onPress={() => setConfirmOpen(true)}
        testID="profile-logout"
      />
      <ConfirmDialog
        visible={confirmOpen}
        title={t('logout.title')}
        body={t('logout.body')}
        confirmLabel={t('logout.confirm')}
        cancelLabel={t('logout.cancel')}
        onConfirm={logOut}
        onCancel={() => setConfirmOpen(false)}
        confirming={signingOut}
        testID="logout-dialog"
      />
    </Screen>
  );
}
