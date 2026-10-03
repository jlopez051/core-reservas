"use client";

import { ImageUploadButton } from "@/components/dashboard/image-upload-button";
import { useEffect } from "react";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { LandingImage } from "@/components/public/landing/landing-image";
import { useZodForm } from "@/hooks/use-zod-form";
import { isApiRequestError } from "@/lib/api-client";
import { saveProduct } from "@/lib/product-api";
import { PRODUCT_FORM_LIMITS, isHttpsImageUrl, toNullableText } from "@/lib/product-format";
import type { ProductDto } from "@/types/product";

/**
 * Create/edit a product (Hito 23a). Mirrors
 * `apps/api/src/schemas/product.schema.ts#createProductSchema` as a UX
 * pre-check; the API re-validates. The photo is an https link (same as the
 * portal images, Hito 21a): no uploads.
 */
const productFormSchema = z.object({
  name: z
    .string()
    .max(PRODUCT_FORM_LIMITS.name, `Máximo ${PRODUCT_FORM_LIMITS.name} caracteres.`)
    .refine((value) => value.trim().length > 0, {
      message: "El nombre es obligatorio.",
    }),
  description: z.string().max(PRODUCT_FORM_LIMITS.description, `Máximo ${PRODUCT_FORM_LIMITS.description} caracteres.`),
  price: z.number().refine((value) => Number.isFinite(value) && value >= 0, {
    message: "El precio debe ser un número mayor o igual que 0.",
  }),
  imageUrl: z.string().refine((value) => value.trim() === "" || isHttpsImageUrl(value.trim()), {
    message: "Pega un enlace que empiece por https://",
  }),
});

type ProductFormValues = z.infer<typeof productFormSchema>;

export function ProductFormDialog({
  open,
  onOpenChange,
  product,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `null` = create mode. */
  product: ProductDto | null;
  onSaved: (product: ProductDto) => void;
}) {
  const {
    register,
    handleValidatedSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useZodForm(productFormSchema, {
    defaultValues: { name: "", description: "", price: 0, imageUrl: "" },
  });

  useEffect(() => {
    if (open) {
      reset({
        name: product?.name ?? "",
        description: product?.description ?? "",
        price: product ? Number(product.price) : 0,
        imageUrl: product?.imageUrl ?? "",
      });
    }
  }, [open, product, reset]);

  const previewUrl = watch("imageUrl").trim();

  async function onValid(values: ProductFormValues) {
    try {
      const saved = await saveProduct(product?.id ?? null, {
        name: values.name.trim(),
        description: toNullableText(values.description),
        price: values.price,
        imageUrl: toNullableText(values.imageUrl),
      });
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setError("name", {
        type: "server",
        message: isApiRequestError(err) ? err.message : "No se pudo guardar el producto.",
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleValidatedSubmit(onValid)} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>{product ? "Editar producto" : "Nuevo producto"}</DialogTitle>
            <DialogDescription>Algo que vendes además de tus servicios.</DialogDescription>
          </DialogHeader>

          <Field id="product-name" label="Nombre" error={errors.name?.message}>
            <input id="product-name" type="text" className={inputClassName} {...register("name")} />
          </Field>

          <Field id="product-price" label="Precio" error={errors.price?.message}>
            <input
              id="product-price"
              type="number"
              step="0.01"
              min={0}
              className={inputClassName}
              {...register("price", { valueAsNumber: true })}
            />
          </Field>

          <Field id="product-description" label="Descripción (opcional)" error={errors.description?.message}>
            <textarea id="product-description" rows={3} className={inputClassName} {...register("description")} />
          </Field>

          <Field id="product-image" label="Foto (opcional)" error={errors.imageUrl?.message}>
            <input
              id="product-image"
              type="url"
              inputMode="url"
              placeholder="https://…"
              className={inputClassName}
              {...register("imageUrl")}
            />
          </Field>
          <ImageUploadButton describedFor="Foto del producto" onUploaded={(url) => setValue("imageUrl", url, { shouldValidate: true, shouldDirty: true })} />
          {previewUrl !== "" && isHttpsImageUrl(previewUrl) && (
            <LandingImage
              key={previewUrl}
              src={previewUrl}
              alt="Vista previa de la foto"
              className="h-32 w-full rounded-md object-cover"
            />
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Guardando…" : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {error && (
        <p role="alert" className="text-xs text-status-cancelled">
          {error}
        </p>
      )}
    </div>
  );
}

export const inputClassName =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
