import { Inter } from "next/font/google";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${inter.className} login-root flex min-h-dvh flex-1 flex-col bg-page text-ink antialiased`}>
      {children}
    </div>
  );
}
