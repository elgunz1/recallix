import type {ComponentProps} from "react";
import {cva,type VariantProps} from "class-variance-authority";
import {clsx} from "clsx";
import {twMerge} from "tailwind-merge";

const buttonVariants=cva("btn",{
  variants:{variant:{default:"primary",outline:"secondary",destructive:"danger",white:"white"}},
  defaultVariants:{variant:"default"},
});

export function Button({className,variant,type="button",...props}:ComponentProps<"button">&VariantProps<typeof buttonVariants>) {
  return <button data-slot="button" type={type} className={twMerge(clsx(buttonVariants({variant}),className))} {...props}/>;
}
