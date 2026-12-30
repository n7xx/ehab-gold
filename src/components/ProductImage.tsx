import Image, { type ImageProps } from "next/image";
import { isBlobProxyImage } from "@/lib/image-url";

/** Product/catalog image: Blob proxy sources load directly, others optimize. */
export function ProductImage({ alt, ...props }: ImageProps) {
  return <Image alt={alt} {...props} unoptimized={props.unoptimized ?? isBlobProxyImage(props.src)} />;
}
