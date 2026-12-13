import { z } from 'zod';
import { MAX_PROPERTY_TEXT_LENGTH } from '@/shared/limits';

/** Text YAML can hold as written: no control character but line breaks and tabs, no lone surrogate. */
export const propertyText = z
  .string()
  .max(MAX_PROPERTY_TEXT_LENGTH)
  .refine(
    (candidate) =>
      !/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/.test(candidate) &&
      !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(candidate),
  );
