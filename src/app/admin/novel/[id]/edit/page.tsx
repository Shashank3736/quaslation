import { requireAdminProfile } from "@/lib/auth/server";
import { notFound } from 'next/navigation';
import React from 'react'
import { getNovel } from './server';
import H1 from '@/components/typography/h1';
import EditNovelForm from './edit-novel-form';
import { markdownToHtml } from '@/lib/utils';

const AdminNovelEdit = async ({ params }: { params: Promise<{ id: string }>}) => {
  await requireAdminProfile();
  const paramsResolved = await params;
  const id = parseInt(paramsResolved.id);

  if(isNaN(id)) notFound();
  
  const novel = await getNovel(id).catch(() => {
    notFound();
  });

  if (!novel) notFound();

  return (
    <div className="py-4">
      <H1>Edit novel</H1>
      <p className="mb-6 mt-2 text-sm text-[#655F6D] dark:text-[#AAA5B7]">{novel.title}</p>
      <EditNovelForm data={novel} html={await markdownToHtml(novel.richText.markdown)} />
    </div>
  );
}

export default AdminNovelEdit