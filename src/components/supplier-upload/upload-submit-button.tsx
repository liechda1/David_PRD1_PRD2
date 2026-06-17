'use client'

import { Loader2, Upload } from 'lucide-react'
import { useFormStatus } from 'react-dom'

import { Button } from '@/components/ui/button'

export function UploadSubmitButton() {
  const { pending } = useFormStatus()

  return (
    <Button type="submit" disabled={pending} className="w-full sm:w-auto">
      {pending ? (
        <>
          <Loader2 className="size-4 animate-spin" />
          Datei wird geprueft...
        </>
      ) : (
        <>
          <Upload className="size-4" />
          XLSX-Datei hochladen
        </>
      )}
    </Button>
  )
}
