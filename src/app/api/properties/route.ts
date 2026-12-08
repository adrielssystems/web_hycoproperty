import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { OFFICIAL_LISTINGS, PropertyListing } from '@/lib/portfolioData';

interface MediaGalleryItem {
  id: string;
  kind: 'image' | 'video';
  url: string;
}

interface DbUnitRow {
  id: number;
  property_id: number;
  unit_number: string;
  unit_type: string;
  area_sqft: string | number;
  rent_price: string | number;
  status: string;
  floor: number;
  image_url: string | null;
  video_url: string | null;
  media_gallery: MediaGalleryItem[] | null;
  property_name: string;
  property_address: string;
  property_type: string;
  property_image: string | null;
  property_video: string | null;
  property_media_gallery: MediaGalleryItem[] | null;
}

function resolveMediaUrl(url: string | null | undefined): string {
  if (!url) return '';
  if (url.startsWith('/api/media/')) {
    const base =
      process.env.CRM_MEDIA_BASE_URL ||
      process.env.NEXT_PUBLIC_CRM_URL ||
      (process.env.NODE_ENV === 'production'
        ? 'https://app.hycopropertymanagement.com'
        : 'http://localhost:3000');
    return `${base.replace(/\/$/, '')}${url}`;
  }
  return url;
}

export async function GET() {
  try {
    await query(`
      ALTER TABLE properties ADD COLUMN IF NOT EXISTS media_gallery JSONB DEFAULT '[]'::jsonb;
      ALTER TABLE units ADD COLUMN IF NOT EXISTS media_gallery JSONB DEFAULT '[]'::jsonb;
    `).catch(() => {});

    const dbUnits = await query<DbUnitRow>(`
      SELECT
        u.id,
        u.property_id,
        u.unit_number,
        u.unit_type,
        u.area_sqft,
        u.rent_price,
        u.status,
        u.floor,
        u.image_url,
        u.video_url,
        u.media_gallery,
        p.name AS property_name,
        p.address AS property_address,
        p.type AS property_type,
        p.image_url AS property_image,
        p.video_url AS property_video,
        p.media_gallery AS property_media_gallery
      FROM units u
      JOIN properties p ON p.id = u.property_id
      WHERE u.status IN ('AVAILABLE', 'UNDER_OFFER', 'OCCUPIED', 'LEASED')
      ORDER BY u.id ASC
    `);

    if (dbUnits && dbUnits.length > 0) {
      const syncedListings: PropertyListing[] = dbUnits.map((row, idx) => {
        const sqft = Number(row.area_sqft) || 1200;
        const monthly = Number(row.rent_price) || 1800;

        const unitGalleryImgs = Array.isArray(row.media_gallery)
          ? row.media_gallery.filter((m) => m.kind === 'image' && m.url).map((m) => resolveMediaUrl(m.url))
          : [];
        const propGalleryImgs = Array.isArray(row.property_media_gallery)
          ? row.property_media_gallery.filter((m) => m.kind === 'image' && m.url).map((m) => resolveMediaUrl(m.url))
          : [];

        const primaryUnitImg = resolveMediaUrl(row.image_url);
        const primaryPropImg = resolveMediaUrl(row.property_image);

        const allGallery = Array.from(
          new Set(
            [primaryUnitImg, ...unitGalleryImgs, primaryPropImg, ...propGalleryImgs].filter(Boolean)
          )
        );

        const cover = allGallery[0] || '/properties/79th-st-1.jpg';
        const gallery = allGallery.length > 0 ? allGallery : ['/properties/79th-st-1.jpg', '/properties/morris-aerial-1.jpg'];

        const category: PropertyListing['category'] =
          row.property_type === 'Industrial'
            ? 'Industrial'
            : row.unit_type.toLowerCase().includes('office') ||
              row.unit_type.toLowerCase().includes('oficina')
            ? 'Office'
            : 'Commercial';

        const isAvailable = row.status === 'AVAILABLE';
        const isUnderOffer = row.status === 'UNDER_OFFER';
        const statusValue = isAvailable ? 'AVAILABLE' : isUnderOffer ? 'UNDER_OFFER' : 'LEASED';

        return {
          id: `db-unit-${row.id}`,
          code: `HYCO-${row.unit_number}`,
          title: {
            en: `${row.property_name} — Suite ${row.unit_number}`,
            es: `${row.property_name} — Suite ${row.unit_number}`,
          },
          subtitle: {
            en: `${row.unit_type} · Floor 0${row.floor || 1} · Live CRM Inventory`,
            es: `${row.unit_type} · Piso 0${row.floor || 1} · Inventario en Tiempo Real CRM`,
          },
          address: row.property_address.split(',')[0] || row.property_address,
          cityStateZip: 'Indianapolis, IN 46268',
          category,
          areaSqft: sqft,
          areaDisplay: {
            en: `${sqft.toLocaleString()} Sq Ft`,
            es: `${sqft.toLocaleString()} Pies²`,
          },
          priceDisplay: {
            en: `$${monthly.toLocaleString()} /Mo`,
            es: `$${monthly.toLocaleString()} /Mes`,
          },
          priceSubtext: {
            en: 'Directly synchronized with HYCO Property Management Operations CRM.',
            es: 'Sincronizado en tiempo real con el CRM de HYCO Property Management.',
          },
          leaseType: {
            en: row.property_type === 'Industrial' ? 'Gross Lease' : 'Commercial Lease',
            es: row.property_type === 'Industrial' ? 'Arrendamiento Bruto (Gross Lease)' : 'Arrendamiento Comercial',
          },
          status: statusValue,
          baths: 1,
          offices: category === 'Industrial' ? 1 : 2,
          levelNumber: String(idx + 1).padStart(2, '0'),
          levelLabel: {
            en: `FLOOR 0${row.floor || 1} · ${sqft.toLocaleString()} SF`,
            es: `PISO 0${row.floor || 1} · ${sqft.toLocaleString()} PIES²`,
          },
          coverImage: cover,
          gallery,
          description: {
            en: `Strategic commercial space located at ${row.property_address}, Indianapolis, IN. Managed by HYCO Property Management with 24/7 maintenance dispatch, professional lease administration, and verified tenant services.`,
            es: `Espacio comercial estratégico ubicado en ${row.property_address}, Indianápolis, IN. Administrado por HYCO Property Management con despacho de mantenimiento 24/7, administración contractual profesional y servicios verificados.`,
          },
          highlights: {
            en: [
              `${sqft.toLocaleString()} Sq Ft ${row.unit_type}`,
              `Located at ${row.property_address}`,
              'Synchronized in real-time with HYCO Admin Dashboard',
              '24/7 emergency repair and certified contractor response',
            ],
            es: [
              `${sqft.toLocaleString()} Pies² de ${row.unit_type}`,
              `Ubicado en ${row.property_address}`,
              'Sincronizado en tiempo real con el CRM de HYCO',
              'Soporte de emergencias 24/7 y red de contratistas certificados',
            ],
          },
          featured: true,
        };
      });

      return NextResponse.json({
        listings: syncedListings,
        syncedFromDb: true,
        total: syncedListings.length,
      });
    }

    return NextResponse.json({
      listings: [],
      syncedFromDb: true,
      total: 0,
    });
  } catch {
    return NextResponse.json({
      listings: [],
      syncedFromDb: false,
      total: 0,
    });
  }
}
