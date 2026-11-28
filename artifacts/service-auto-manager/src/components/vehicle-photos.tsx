import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, ImageOff, Trash2, X } from 'lucide-react';
import {
  getListVehiclePhotosQueryKey,
  useAddVehiclePhoto,
  useListVehiclePhotos,
  useRemoveVehiclePhoto
} from '@workspace/api-client-react';
import type { VehiclePhoto } from '@workspace/api-client-react';
import { useSettings } from '@/lib/settings';
import { resizeImageToDataUrl } from '@/lib/image';

/**
 * Vehicle page: every photo of the car in one place. Photos can be added here
 * directly (no visit needed — e.g. condition at drop-off); photos added on its
 * service visits are shown too, labelled with the visit.
 */
export function VehiclePhotosSection({ vehicleId }: { vehicleId: number }) {
  const { t, formatDate } = useSettings();
  const queryClient = useQueryClient();
  const query = useListVehiclePhotos(vehicleId, { query: { queryKey: getListVehiclePhotosQueryKey(vehicleId) } });
  const add = useAddVehiclePhoto();
  const remove = useRemoveVehiclePhoto();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<VehiclePhoto | null>(null);
  const photos = query.data ?? [];
  const refresh = () => queryClient.invalidateQueries({ queryKey: getListVehiclePhotosQueryKey(vehicleId) });

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setError('');
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const dataUrl = await resizeImageToDataUrl(file);
        await add.mutateAsync({ id: vehicleId, data: { dataUrl, caption: null } });
      }
      await refresh();
    } catch {
      setError(t('Poza nu a putut fi încărcată. Încearcă din nou.'));
    } finally {
      setUploading(false);
    }
  };

  const deletePhoto = (photo: VehiclePhoto) => {
    remove.mutate({ photoId: photo.id }, { onSuccess: () => { refresh(); setOpen(null); } });
  };

  return (
    <section className="surface vehicle-photos" data-testid="section-vehicle-photos">
      <div className="section-head">
        <div>
          <p className="eyebrow">{t('POZE')}</p>
          <h2>{t('Poze cu mașina')}{photos.length > 0 && <span className="photo-count">{photos.length}</span>}</h2>
        </div>
        <label className={`button button-secondary ${uploading ? 'is-busy' : ''}`}>
          <Camera size={16} />{uploading ? t('Se încarcă...') : t('Adaugă poze')}
          <input type="file" accept="image/*" multiple hidden disabled={uploading} onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} data-testid="input-upload-vehicle-photo" />
        </label>
      </div>
      {error && <p className="form-error" style={{ margin: '0 22px 12px' }}>{error}</p>}
      {query.isLoading ? (
        <p className="settings-note" style={{ padding: '0 22px 20px' }}>{t('Se încarcă...')}</p>
      ) : photos.length === 0 ? (
        <div className="vehicle-photos-empty" data-testid="empty-vehicle-photos">
          <ImageOff size={20} />
          <span>{t('Nicio poză încă. Fă poze la primire (caroserie, kilometraj, nivel combustibil) sau cu problema și reparația.')}</span>
        </div>
      ) : (
        <div className="vehicle-photo-grid">
          {photos.map((photo) => (
            <button type="button" className="vehicle-photo-tile" key={`${photo.source}-${photo.id}`} onClick={() => setOpen(photo)} data-testid={`vehicle-photo-${photo.source}-${photo.id}`}>
              <img src={photo.dataUrl} alt="" loading="lazy" />
              <span className="vehicle-photo-meta">{formatDate(photo.createdAt)}{photo.source === 'visit' && <> · {t('vizită')}</>}</span>
            </button>
          ))}
        </div>
      )}

      {open && (
        <div className="modal-backdrop photo-viewer" role="dialog" aria-modal="true" onClick={() => setOpen(null)} data-testid="dialog-photo-viewer">
          <div className="photo-viewer-card" onClick={(e) => e.stopPropagation()}>
            <img src={open.dataUrl} alt="" />
            <div className="photo-viewer-bar">
              <span>{formatDate(open.createdAt)}{open.source === 'visit' && open.visitIssue ? ` · ${t('Vizită')}: ${open.visitIssue}` : ''}</span>
              {open.source === 'vehicle' && (
                <button type="button" className="button button-secondary" onClick={() => deletePhoto(open)} disabled={remove.isPending} data-testid="button-delete-vehicle-photo"><Trash2 size={15} />{t('Șterge poza')}</button>
              )}
              <button type="button" className="icon-button" onClick={() => setOpen(null)} aria-label={t('Închide')}><X size={18} /></button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
