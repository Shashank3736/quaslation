import H2 from '@/components/typography/h2'
import React from 'react'
import CreateNovelForm from './create-novel-form'

const AdminNovelCreate = () => {
  return (
    <div className="py-4">
      <H2>Create New Novel</H2>
      <div className="mt-6"><CreateNovelForm /></div>
    </div>
  )
}

export default AdminNovelCreate