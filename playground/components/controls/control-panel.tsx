"use client";

import { RotateCcw, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { Schema, Values } from "./schema";

type PanelProps<S extends Schema> = {
  schema: S;
  values: Values<S>;
  onChange: <K extends keyof S>(key: K, value: Values<S>[K]) => void;
  onReset: () => void;
  onRandomize: () => void;
};

export function ControlPanel<S extends Schema>({ schema, values, onChange, onReset, onRandomize }: PanelProps<S>) {
  return (
    <div className="space-y-5">
      {(Object.keys(schema) as (keyof S & string)[]).map((key) => {
        const c = schema[key];
        const id = `control-${key}`;
        const value = values[key];
        if (c.type === "number") {
          return (
            <div key={key} className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <Label htmlFor={id}>{c.label}</Label>
                <span className="tabular-nums text-muted-foreground">{value as number}</span>
              </div>
              <Slider
                id={id}
                min={c.min}
                max={c.max}
                step={c.step}
                value={[value as number]}
                onValueChange={([v]) => onChange(key, v as Values<S>[typeof key])}
                className="py-3"
              />
            </div>
          );
        }
        if (c.type === "boolean") {
          return (
            <div key={key} className="flex min-h-11 items-center justify-between">
              <Label htmlFor={id}>{c.label}</Label>
              <Switch id={id} checked={value as boolean} onCheckedChange={(v) => onChange(key, v as Values<S>[typeof key])} />
            </div>
          );
        }
        return (
          <div key={key} className="space-y-2">
            <Label htmlFor={id}>{c.label}</Label>
            <Select value={value as string} onValueChange={(v) => onChange(key, v as Values<S>[typeof key])}>
              <SelectTrigger id={id} className="h-11 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {c.options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        );
      })}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <Button variant="outline" className="h-11" onClick={onReset}>
          <RotateCcw className="size-4" /> Reset
        </Button>
        <Button className="h-11" onClick={onRandomize}>
          <Shuffle className="size-4" /> Randomize
        </Button>
      </div>
    </div>
  );
}
