import { ReactNode } from 'react';

type Props = {
  children: ReactNode;
};

const AuthLayout = ({ children }: Props) => {
  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#FBF8F3] px-4 py-10 font-[family-name:var(--font-manrope)] text-[#1D1A24] dark:bg-[#111015] dark:text-[#F3EFE7]">
      {children}
    </div>
  );
};

export default AuthLayout;
