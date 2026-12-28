import { ModeToggle } from '@/components/system/dark-mode-button'
import H2 from '@/components/typography/h2'
import { Button } from '@/components/ui/button'
import { getAdminProfile } from '@/lib/auth/server'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import React from 'react'

const AdminLayout = async ({ children }:{ children: React.ReactNode }) => {
  const admin = await getAdminProfile()
  if (!admin) {
    redirect('/')
  }

  return (
    <div className='flex h-screen w-screen p-4 bg-background bg-pattern bg-vignette'>
      <aside className='glass border border-white/15 p-8 mr-4 rounded-lg min-w-60 hidden md:flex flex-col justify-between'>
        <div className='flex flex-col'>
          <H2 className='text-center mb-8 text-gradient-indigo-violet'>Actions</H2>
          <Button className='mb-4' variant={"outline"} asChild>
            <Link href={"/"} className='flex items-center'>
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="size-4 mr-2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
              </svg>
              <p>
                Back to Main
              </p>
            </Link>
          </Button>
          <Button className='mb-4' asChild><Link href={"/admin"}>Admin Page</Link></Button>
          <Button className='mb-4' asChild><Link href={"/admin/novel/create"}>+ Create Novel</Link></Button>
          <ModeToggle showTheme />
        </div>
        <H2 className="text-gradient-indigo-violet">Quaslation</H2>
      </aside>
      <section className='overflow-auto w-full'>
        {children}
      </section>
    </div>
  )
}

export default AdminLayout