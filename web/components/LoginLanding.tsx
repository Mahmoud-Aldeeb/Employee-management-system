import { Suspense } from 'react';
import AuthRedirect from './AuthRedirect';
import CopyrightYear from './CopyrightYear';
import DemoLogin from './DemoLogin';
import LoginForm from './LoginForm';
import LoginLeftSide from './LoginLeftSide';

export default function LoginLanding() {
  return (
    <div className="min-h-dvh flex flex-col md:flex-row">
      <LoginLeftSide />
      <div className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-y-auto p-6 sm:p-12 md:w-1/2 lg:p-16">
        <div className="relative z-10 w-full max-w-md animate-fade-in">
          <div className="mb-10 text-center md:text-left">
            <h1 className="mb-3 text-3xl font-medium leading-9 tracking-tight text-slate-900">
              Welcome Back
            </h1>
            <p className="text-slate-500">
              Sign in with your work email. Your account decides what you see.
            </p>
          </div>

          <Suspense fallback={null}>
            <LoginForm />
          </Suspense>

          <Suspense fallback={null}>
            <DemoLogin />
          </Suspense>

          <div className="mt-12 text-center text-sm text-slate-400 md:text-left">
            <p>
              © <CopyrightYear /> Aldeeb. All rights reserved.
            </p>
          </div>
        </div>
      </div>
      <Suspense fallback={null}>
        <AuthRedirect />
      </Suspense>
    </div>
  );
}
