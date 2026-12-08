import type { ComponentId } from "./blueprints.ts";
import { COMPONENT_CSS } from "./styles.ts";
import type { TemplateFile } from "./templates-react.ts";

/**
 * Vue 3 and Nuxt component foundation: Single File Components with
 * `<script setup lang="ts">` and scoped styles that only use design tokens.
 * Names follow the Vue style guide's "Base" prefix for app-wide base components.
 * BaseTextField uses defineModel, which needs Vue 3.4 or later.
 */
export const VUE_NAMES: Record<ComponentId, string> = {
  button: "BaseButton",
  "text-field": "BaseTextField",
  card: "BaseCard",
  alert: "BaseAlert",
  "empty-state": "BaseEmptyState",
};

const SCRIPT_AND_TEMPLATE: Record<ComponentId, string> = {
  button: `<script setup lang="ts">
/** The project's button: add a variant here instead of creating another button. */
withDefaults(
  defineProps<{
    variant?: "primary" | "secondary" | "ghost" | "destructive";
    size?: "sm" | "md" | "lg";
    type?: "button" | "submit" | "reset";
  }>(),
  { variant: "primary", size: "md", type: "button" },
);
</script>

<template>
  <button :type="type" :class="['button', variant, size]"><slot /></button>
</template>`,
  "text-field": `<script setup lang="ts">
/** A labelled input with an accessible hint and error message. Use with v-model. */
defineOptions({ inheritAttrs: false });
const props = defineProps<{ id: string; label: string; hint?: string; error?: string }>();
const model = defineModel<string>();
const describedBy = () =>
  [props.hint && \`\${props.id}-hint\`, props.error && \`\${props.id}-error\`]
    .filter(Boolean)
    .join(" ") || undefined;
</script>

<template>
  <div class="field">
    <label :for="id" class="label">{{ label }}</label>
    <input
      :id="id"
      v-model="model"
      class="input"
      :aria-invalid="error ? true : undefined"
      :aria-describedby="describedBy()"
      v-bind="$attrs"
    />
    <p v-if="hint" :id="\`\${id}-hint\`" class="hint">{{ hint }}</p>
    <p v-if="error" :id="\`\${id}-error\`" class="error" role="alert">{{ error }}</p>
  </div>
</template>`,
  card: `<script setup lang="ts">
withDefaults(defineProps<{ title?: string; headingLevel?: 2 | 3 | 4 }>(), { headingLevel: 2 });
</script>

<template>
  <div class="card">
    <component :is="\`h\${headingLevel}\`" v-if="title" class="title">{{ title }}</component>
    <slot />
  </div>
</template>`,
  alert: `<script setup lang="ts">
/** Danger alerts interrupt screen readers (role="alert"); the others are polite. */
withDefaults(
  defineProps<{ tone?: "info" | "success" | "warning" | "danger"; title?: string }>(),
  { tone: "info" },
);
</script>

<template>
  <div :role="tone === 'danger' ? 'alert' : 'status'" :class="['alert', tone]">
    <p v-if="title" class="title">{{ title }}</p>
    <slot />
  </div>
</template>`,
  "empty-state": `<script setup lang="ts">
withDefaults(defineProps<{ title: string; description?: string; headingLevel?: 1 | 2 | 3 }>(), {
  headingLevel: 2,
});
</script>

<template>
  <div class="empty">
    <component :is="\`h\${headingLevel}\`" class="title">{{ title }}</component>
    <p v-if="description" class="description">{{ description }}</p>
    <slot name="action" />
  </div>
</template>`,
};

export function vueComponent(id: ComponentId): TemplateFile[] {
  const content = `${SCRIPT_AND_TEMPLATE[id]}\n\n<style scoped>\n${COMPONENT_CSS[id]}</style>\n`;
  return [{ path: `${VUE_NAMES[id]}.vue`, content }];
}

/** Nuxt's error page (error.vue next to app.vue). Uses BaseButton and BaseEmptyState. */
export const NUXT_ERROR = `<script setup lang="ts">
import type { NuxtError } from "#app";

const props = defineProps<{ error: NuxtError }>();
const notFound = computed(() => props.error.statusCode === 404);
const handleError = () => clearError({ redirect: "/" });
</script>

<template>
  <main>
    <BaseEmptyState
      :heading-level="1"
      :title="notFound ? 'Page not found' : 'Something went wrong'"
      :description="
        notFound
          ? 'The page you are looking for does not exist or has moved.'
          : 'Please try again. If the problem continues, contact support.'
      "
    >
      <template #action>
        <BaseButton @click="handleError">Go to the home page</BaseButton>
      </template>
    </BaseEmptyState>
  </main>
</template>
`;
