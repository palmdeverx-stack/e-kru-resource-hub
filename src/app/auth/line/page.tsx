import { Suspense } from 'react';

import { SplashScreen } from 'src/components/loading-screen';

import { JwtLineView } from 'src/auth/view/jwt/jwt-line-view';

export default function Page() {
  return (
    <Suspense fallback={<SplashScreen />}>
      <JwtLineView />
    </Suspense>
  );
}
