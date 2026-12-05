import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ExternalLink } from 'lucide-react';
import {
  formatMinutes,
  importedRecipe,
  importedUnitCost,
  makerWorldUrl,
  matchMaterial,
  profileTotals,
  selectPlates,
  sumPlates,
  translateToSpanish,
  type MakerWorldDesign,
} from '@inv3d/core';
import { DurationInput, Field, NumberInput, Select } from '../../components/forms';
import { Options } from '../../components/pickers';
import { Button, ErrorMessage, Input } from '../../components/ui';
import { useTable } from '../../lib/data';
import { fetchMakerWorldDesign } from '../../lib/makerworld';
import { usePrinterModels } from '../../lib/references';
import { useCostInputs } from '../costs/RecipeForm';

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Estado de la importación dentro del alta de un producto. */
export function useMakerWorldImport(onFetched: (design: MakerWorldDesign, name: string, filamentCount: number) => void) {
  const materials = useTable('materials');
  const printers = useTable('printers');
  const models = usePrinterModels();
  const costs = useCostInputs();

  const [url, setUrl] = useState('');
  const [design, setDesign] = useState<MakerWorldDesign | null>(null);
  const [spanishTitle, setSpanishTitle] = useState('');
  const [profileId, setProfileId] = useState(0);
  const [units, setUnits] = useState<number | null>(1);
  // null / ausente = el valor importado; lo demás es una corrección a mano.
  const [minutesEdit, setMinutesEdit] = useState<number | null>(null);
  const [gramsEdit, setGramsEdit] = useState<Record<string, number>>({});
  const [chosen, setChosen] = useState<Record<string, string>>({});

  function resetEdits() {
    setMinutesEdit(null);
    setGramsEdit({});
  }

  const request = useMutation({
    mutationFn: async (link: string) => {
      const fetched = await fetchMakerWorldDesign(link);
      return { design: fetched, name: await translateToSpanish(fetched.title) };
    },
    onMutate: () => setDesign(null),
    onSuccess: ({ design: result, name }) => {
      setDesign(result);
      setSpanishTitle(name);
      setProfileId(result.selectedProfileId);
      setUnits(1);
      setChosen({});
      resetEdits();
      const profile = result.profiles.find((p) => p.id === result.selectedProfileId)!;
      onFetched(result, name, sumPlates(profile.plates).filamentCount);
    },
  });

  const defaultPrinter = printers.data?.find((p) => p.is_default);
  const printerModel = models.data?.find((m) => m.id === defaultPrinter?.model_id)?.model ?? null;
  const profile = design?.profiles.find((p) => p.id === profileId);
  const selection = profile ? selectPlates(profile, printerModel) : null;
  const totals = selection ? sumPlates(selection.plates) : null;
  const activeMaterials = (materials.data ?? []).filter((m) => m.active);
  const minutes = minutesEdit ?? totals?.minutes ?? 0;
  const byType = (totals?.byType ?? []).map((f) => ({ type: f.type, grams: gramsEdit[f.type] ?? round2(f.grams) }));
  const materialByType = Object.fromEntries(byType.map((f) => [f.type, chosen[f.type] ?? matchMaterial(f.type, activeMaterials)]));

  return {
    url,
    setUrl,
    fetching: request.isPending,
    error: request.error,
    fetch: () => {
      if (url.trim() && !request.isPending) request.mutate(url.trim());
    },
    clear: () => {
      request.reset();
      setDesign(null);
      setUrl('');
    },
    design,
    /** El título en español, o null si no hay nada distinto del original. */
    translatedName: design && spanishTitle !== design.title ? spanishTitle : null,
    unitCost: importedUnitCost({ minutes, byType }, units ?? 0, materialByType, costs.materialCost, costs.printerHourly(null), costs.defaults, costs.laborHourCost),
    profile,
    selection,
    printerModel,
    materials: materials.data,
    selectProfile: (id: number) => {
      setProfileId(id);
      resetEdits();
    },
    units,
    setUnits,
    minutes,
    setMinutes: setMinutesEdit,
    byType,
    setGrams: (type: string, grams: number) => setGramsEdit((prev) => ({ ...prev, [type]: grams })),
    materialByType,
    setMaterial: (type: string, id: string) => setChosen((prev) => ({ ...prev, [type]: id })),
    /** Lo que hay que guardar, o null si no se importó nada. Lanza si falta completar algo. */
    toSave: () =>
      design && profile
        ? { source_url: makerWorldUrl(design.designId, profile.id), recipe: importedRecipe({ minutes, byType }, units ?? 0, materialByType, costs.defaults) }
        : null,
  };
}

type Importer = ReturnType<typeof useMakerWorldImport>;

/** Campo del link, datos del diseño y elección del perfil. */
export function MakerWorldLink({ importer }: { importer: Importer }) {
  const { design, profile } = importer;
  return (
    <div className="space-y-3 rounded-xl border border-line p-3">
      <div className="flex items-end gap-2">
        <Field label="Link de MakerWorld" hint="Opcional: completa el producto y su receta" className="flex-1">
          <Input
            value={importer.url}
            onChange={(e) => importer.setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                importer.fetch();
              }
            }}
            placeholder="https://makerworld.com/es/models/…"
          />
        </Field>
        <Button variant="outline" className="mb-[22px]" loading={importer.fetching} disabled={!importer.url.trim()} onClick={importer.fetch}>
          Traer
        </Button>
      </div>
      <ErrorMessage error={importer.error} />
      {design && profile && (
        <>
          <div className="flex gap-3">
            {design.coverUrl && <img src={design.coverUrl} alt="" referrerPolicy="no-referrer" className="size-20 shrink-0 rounded-lg object-cover" />}
            <div className="min-w-0 space-y-1 text-sm">
              <p className="font-semibold break-words">{design.title}</p>
              <p className="text-muted">{[design.creator, design.license && `Licencia: ${design.license}`].filter(Boolean).join(' · ')}</p>
              <div className="flex flex-wrap gap-3">
                <a
                  href={makerWorldUrl(design.designId, profile.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline"
                >
                  Ver diseño
                  <ExternalLink className="size-3.5" />
                </a>
                <button type="button" className="font-medium text-accent-text hover:underline" onClick={importer.clear}>
                  Quitar importación
                </button>
              </div>
            </div>
          </div>
          <Field label="Perfil de impresión">
            <Select value={profile.id} onChange={(e) => importer.selectProfile(Number(e.target.value))}>
              {design.profiles.map((p) => {
                const t = profileTotals(p, importer.printerModel);
                return (
                  <option key={p.id} value={p.id}>
                    {`${p.title} · ${formatMinutes(t.minutes)} · ${round2(t.grams)} g`}
                  </option>
                );
              })}
            </Select>
          </Field>
        </>
      )}
    </div>
  );
}

/** La receta que se va a crear, corregible antes de guardar. */
export function MakerWorldRecipe({ importer }: { importer: Importer }) {
  const { selection } = importer;
  if (!selection) return null;
  const plates = selection.plates.length;
  return (
    <div className="space-y-3 rounded-xl border border-line p-3">
      <div>
        <p className="text-sm font-semibold">Receta</p>
        <p className="text-xs text-muted">
          {plates} {plates === 1 ? 'placa' : 'placas'}
        </p>
        {!selection.matchesPrinter && (
          <p className="mt-1 text-xs text-warning">
            Tiempos y gramos calculados para {selection.printer || 'otra impresora'}; revisalos para tu impresora.
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <Field label="Tiempo total">
          <DurationInput minutes={Math.round(importer.minutes)} onChange={importer.setMinutes} />
        </Field>
        <Field label="Unidades que rinden estas placas" className="min-w-40 flex-1">
          <NumberInput min={1} value={importer.units} onChange={importer.setUnits} />
        </Field>
      </div>
      {importer.byType.map((f) => (
        <div key={f.type} className="flex items-end gap-2">
          <Field label={`${f.type}: gramos`} className="w-32">
            <NumberInput min={0} value={f.grams} onChange={(v) => importer.setGrams(f.type, v ?? 0)} />
          </Field>
          <Field label="Material" className="flex-1">
            <Select value={importer.materialByType[f.type]} onChange={(e) => importer.setMaterial(f.type, e.target.value)}>
              <Options items={importer.materials} empty="Elegí un material" />
            </Select>
          </Field>
        </div>
      ))}
    </div>
  );
}
