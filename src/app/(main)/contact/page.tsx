import ContactForm from './form';
import JoinDiscord from '@/components/shared/join-discord';

export default function ContactPage() {
  return (
    <div className="mx-auto w-full max-w-[760px] px-4 py-12 sm:px-6 sm:py-16">
      <div className="border-b border-[#E7E0D6] pb-8 dark:border-[#272531]">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#3F52CE] dark:text-[#9FB0FF]">Quaslation</p>
        <h1 className="mt-2 font-[family-name:var(--font-newsreader)] text-[2.5rem] font-medium leading-[1.04] tracking-[-0.035em] sm:text-[3rem]">Contact us</h1>
        <p className="mt-3 max-w-xl text-pretty text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7] sm:text-base sm:leading-7">
          Questions, feedback, or a translation request? Send us a message or join the community Discord.
        </p>
      </div>
      <div className="mt-8 flex flex-col gap-6">
        <JoinDiscord variant="editorial" />
        <div className="rounded-[5px] border border-[#E4DDD3] bg-white p-5 dark:border-[#302E3A] dark:bg-[#1B1A22] sm:p-6">
          <ContactForm />
        </div>
        <p className="text-center text-sm leading-6 text-[#655F6D] dark:text-[#AAA5B7]">
          Alternatively, email us at{" "}
          <a className="font-semibold text-[#3F52CE] underline underline-offset-4 dark:text-[#9FB0FF]" href="mailto:mail@quaslation.com">mail@quaslation.com</a>
        </p>
      </div>
    </div>
  );
}
