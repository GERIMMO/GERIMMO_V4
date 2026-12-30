import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const boutonSecondaire = "border-border bg-[var(--action-secondaire)] text-[color:var(--action-secondaire-texte)] hover:border-[color:var(--marque)] hover:bg-[var(--action-secondaire-survol)] aria-expanded:bg-[var(--action-secondaire-survol)]"

const variantesBouton = cva(
  "bouton-thira group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[background-color,border-color,box-shadow,transform] outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "border-[color:var(--action-principale)] bg-primary text-primary-foreground hover:bg-[var(--action-principale-survol)]",
        outline: boutonSecondaire,
        secondary: boutonSecondaire,
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-[var(--action-danger)] text-[color:var(--action-danger-texte)] hover:bg-[var(--action-danger-survol)] focus-visible:border-destructive/40 focus-visible:ring-destructive/20",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        // pointer-coarse:min-h-11 (24/09) : un lien habillé en bouton garde la cible
        // tactile de 44 px, comme les boutons natifs du filet de globals.css.
        default:
          "h-8 gap-1.5 px-2.5 pointer-coarse:min-h-11 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 pointer-coarse:min-h-11 text-[length:var(--pas-mention)] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 gap-1.5 px-2.5 pointer-coarse:min-h-11 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "bouton-thira-icone size-8",
        "icon-xs":
          "bouton-thira-icone size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "bouton-thira-icone size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "bouton-thira-icone size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/**
 * Les classes d'un bouton — y compris posées sur autre chose qu'un <button>.
 *
 * LE FILET INVISIBLE, constaté au navigateur le 12/09. `cva` CONCATÈNE ses
 * classes : la base pose `border-transparent`, la variante `outline` pose
 * `border-border`, et c'est l'ordre de la feuille de style compilée qui
 * tranche — pas l'ordre d'écriture. Dans <Button>, `cn` (tailwind-merge)
 * dédoublonnait et gardait la bonne ; appelée nue sur un <Link>, comme le font
 * quarante-six endroits du produit, la fonction rendait les deux et le bouton
 * « outline » perdait son filet. Il devenait un texte flottant : plus rien ne
 * disait que c'était un bouton.
 *
 * La fusion vit donc ICI désormais, et non dans les appelants : un appelant
 * peut oublier `cn`, la fonction ne le peut pas.
 */
function buttonVariants(options?: Parameters<typeof variantesBouton>[0]) {
  return cn(variantesBouton(options))
}

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof variantesBouton>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-size={size}
      className={buttonVariants({ variant, size, className })}
      {...props}
    />
  )
}

export { Button, buttonVariants }
