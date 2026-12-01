import React from 'react';
import { ForgotPasswordForm } from '../features/auth/components/ForgotPasswordForm';

export const ForgotPasswordPage: React.FC = () => {
  return (
    <div className="flex-1 flex flex-col w-full min-h-screen items-center justify-center p-6 sm:p-12">
      <ForgotPasswordForm />
    </div>
  );
};
