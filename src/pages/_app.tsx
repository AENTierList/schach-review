import "@fontsource/roboto/400.css";
import "@fontsource/roboto/500.css";
import "@fontsource/roboto/700.css";
import "@fontsource/roboto/900.css";
import { AppProps } from "next/app";
import Head from "next/head";
import AppShell from "@/sections/appShell";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { APP_NAME } from "@/config/app";

const queryClient = new QueryClient();

export default function MyApp({ Component, pageProps }: AppProps) {
  return (
    <QueryClientProvider client={queryClient}>
      <Head>
        <title>{APP_NAME}</title>
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover"
        />
      </Head>
      <AppShell>
        <Component {...pageProps} />
      </AppShell>
    </QueryClientProvider>
  );
}
