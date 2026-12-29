import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fapi } from '../../../api/axios'
import { Avatar } from '../../../shared/components/Avatar'

// The product photo in the detail header, the way the classic page shows it: a white rounded card with a soft shadow that
// holds the whole picture (object-contain, so a tall bottle is not cropped to a square). Without a photo, or when it cannot
// be loaded, the initials badge is shown instead.
// Since round 21 (API #680, BUG-281) get.php's image_url is product/fapi/photo.php?id=N&size=small, which answers the picture only
// to the API key (GET-checked 29 Dec 2026: t001.png, image/png). An <img> cannot send the key, so a fapi picture is read through the
// key-authenticated client as a blob and shown from an object URL.
const SIZE = 72

function useKeyedPicture(src: string | undefined) {
  const keyed = !!src && src.includes('/fapi/')
  const q = useQuery({
    queryKey: ['keyedPicture', src],
    queryFn: async ({ signal }) => (await fapi.get<Blob>(src!, { responseType: 'blob', signal })).data,
    enabled: keyed,
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
  const isImage = !!q.data && q.data.type.startsWith('image/')
  const url = useMemo(() => (q.data && isImage ? URL.createObjectURL(q.data) : undefined), [q.data, isImage])
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url])
  if (!keyed) return { url: src, failed: false }
  return { url, failed: q.isError || (!!q.data && !isImage) }
}

export function ProductHeroImage({ src, name, fallbackRounded, fallbackColor }: { src: string | undefined; name: string; fallbackRounded: 'full' | 'lg'; fallbackColor: string }) {
  const [failed, setFailed] = useState(false)
  const pic = useKeyedPicture(src)
  if (!pic.url || failed || pic.failed) return <Avatar name={name} size={SIZE} rounded={fallbackRounded} color={fallbackColor} />
  return (
    <span className="flex shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow-md ring-1 ring-black/10" style={{ width: SIZE, height: SIZE }}>
      <img src={pic.url} alt={name} onError={() => setFailed(true)} className="max-h-full max-w-full object-contain" />
    </span>
  )
}
