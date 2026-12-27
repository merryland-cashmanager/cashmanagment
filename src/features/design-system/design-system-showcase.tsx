"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Heart,
  Home,
  IndianRupee,
  Info,
  Plus,
  Settings,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  AmountDisplay,
  ConfirmActionDialog,
  EmptyState,
  ErrorState,
  PageHeader,
  ResponsiveContainer,
  SectionHeader,
  StatusBadge,
} from "@/components/shared";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  IconButton,
  Input,
  Label,
  RadioGroup,
  RadioGroupItem,
  SearchInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Skeleton,
  Slider,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from "@/components/ui";
import { toast } from "@/stores";

const COLOR_TOKENS = [
  { name: "Background / Surface", token: "--background", hex: "#E8EBEF" },
  { name: "Light Shadow", token: "--shadow-light", hex: "#FFFFFF" },
  { name: "Dark Shadow", token: "--shadow-dark", hex: "#B8C0CC" },
  { name: "Primary Green", token: "--primary", hex: "#287653" },
  { name: "Primary Hover", token: "--primary-hover", hex: "#216346" },
  { name: "Primary Active", token: "--primary-active", hex: "#1B533A" },
  { name: "Primary Text", token: "--foreground", hex: "#26332D" },
  {
    name: "Secondary Text",
    token: "--foreground-secondary",
    hex: "#525D62",
  },
  { name: "Muted Text", token: "--muted-foreground", hex: "#586369" },
  { name: "Success", token: "--success", hex: "#1F6D47" },
  { name: "Expense / Destructive", token: "--destructive", hex: "#B64336" },
  { name: "Warning", token: "--warning", hex: "#855312" },
  { name: "Subtle Border", token: "--border", hex: "#D1D7DE" },
] as const;

const SPACING_TOKENS = [
  { name: "4px (1)", cls: "w-1" },
  { name: "8px (2)", cls: "w-2" },
  { name: "12px (3)", cls: "w-3" },
  { name: "16px (4)", cls: "w-4" },
  { name: "24px (6)", cls: "w-6" },
  { name: "32px (8)", cls: "w-8" },
  { name: "44px Touch Target", cls: "w-11" },
] as const;

export function DesignSystemShowcase() {
  const [searchValue, setSearchValue] = React.useState("");
  const [inputValue, setInputValue] = React.useState("Counter Shift A");
  const [notesValue, setNotesValue] = React.useState("");
  const [selectedCategory, setSelectedCategory] = React.useState("yoga");
  const [switchOff, setSwitchOff] = React.useState(false);
  const [switchOn, setSwitchOn] = React.useState(true);
  const [checkedPrimary, setCheckedPrimary] = React.useState(true);
  const [checkedSecondary, setCheckedSecondary] = React.useState(false);
  const [radioValue, setRadioValue] = React.useState("individual");
  const [sliderValue, setSliderValue] = React.useState([42]);
  const [isPressedDemo, setIsPressedDemo] = React.useState(true);
  const [dialogOpen, setDialogOpen] = React.useState(false);

  return (
    <main className="min-h-dvh bg-[var(--background)] py-8 sm:py-10">
      <ResponsiveContainer maxWidth="xl" className="space-y-10">
        <PageHeader
          title="CashTrack Neumorphic Design System"
          description="Development-only Soft UI component showcase implementing the reference surface material, upper-left directional lighting, deep green brand accents, and WCAG AA accessibility tokens."
          badge={<StatusBadge status="demo" label="Dev Preview Only" />}
          actions={
            <Button asChild variant="secondary" size="sm">
              <Link href="/login">
                <ArrowLeft className="size-4" aria-hidden="true" />
                <span>Back to Login</span>
              </Link>
            </Button>
          }
        />

        {/* 1. Design Foundations */}
        <section className="space-y-5">
          <SectionHeader
            title="1. Design Foundations"
            description="Centralized CSS custom properties, upper-left lighting depth tiers, typography hierarchy, 4px spacing scale, and corner radii."
          />

          {/* Color Palette */}
          <Card>
            <CardHeader>
              <CardTitle>Colour Tokens</CardTitle>
              <CardDescription>
                Single neutral grey surface (#E8EBEF) paired with deep green
                primary accents and AA-verified text contrast.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {COLOR_TOKENS.map((item) => (
                <div
                  key={item.token}
                  className="flex min-w-0 items-center gap-3 rounded-[12px] bg-[var(--surface)] p-3 shadow-[var(--shadow-recessed-sm)]"
                >
                  <div
                    className="size-10 shrink-0 rounded-[10px] border border-black/10 shadow-[var(--shadow-raised-sm)]"
                    style={{ backgroundColor: item.hex }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--foreground)]">
                      {item.name}
                    </p>
                    <p className="truncate font-mono text-[11px] text-[var(--muted-foreground)]">
                      {item.hex} · {item.token}
                    </p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Elevation & Depth Surfaces */}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Card variant="standard">
              <CardHeader>
                <CardTitle className="text-base">Raised Surface</CardTitle>
                <CardDescription>
                  Standard 6px/12px dual directional shadows
                </CardDescription>
              </CardHeader>
            </Card>
            <Card variant="elevated">
              <CardHeader>
                <CardTitle className="text-base">Elevated Surface</CardTitle>
                <CardDescription>
                  Prominent 9px/18px depth for modals & focal cards
                </CardDescription>
              </CardHeader>
            </Card>
            <Card variant="recessed">
              <CardHeader>
                <CardTitle className="text-base">Recessed Surface</CardTitle>
                <CardDescription>
                  Inset 4px/8px carved container for inputs & tracks
                </CardDescription>
              </CardHeader>
            </Card>
            <div className="rounded-[var(--radius-card)] border border-[var(--border)]/60 bg-[var(--surface)] p-5 shadow-[var(--shadow-pressed)] sm:p-6">
              <h3 className="text-base font-semibold tracking-tight text-[var(--foreground)]">
                Pressed Surface
              </h3>
              <p className="mt-1.5 text-sm text-[var(--foreground-secondary)]">
                Inset 3px/6px tactile depressed state
              </p>
            </div>
          </div>

          {/* Typography, Spacing & Radius */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Typography & INR Tabular Values</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-[12px] p-3.5 shadow-[var(--shadow-recessed-sm)] space-y-2">
                  <p className="text-2xl font-semibold tracking-tight text-[var(--foreground)]">
                    Page Title (24px / 600)
                  </p>
                  <p className="text-lg font-semibold text-[var(--foreground)]">
                    Section Title (18px / 600)
                  </p>
                  <p className="text-base font-semibold text-[var(--foreground)]">
                    Card Title (16px / 600)
                  </p>
                  <p className="text-sm text-[var(--foreground)]">
                    Body text (14px) — clean Geist sans for daily entries.
                  </p>
                  <p className="text-xs text-[var(--foreground-secondary)]">
                    Supporting metadata (12px) — IST business date context.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] p-3.5 shadow-[var(--shadow-recessed-sm)]">
                  <div>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Sample INR Formats
                    </p>
                    <div className="mt-1 flex flex-wrap gap-3">
                      <AmountDisplay paise={50000} size="sm" />
                      <AmountDisplay paise={1250000} size="sm" />
                      <AmountDisplay
                        paise={12500000}
                        size="md"
                        tone="positive"
                      />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>4px Spacing & Corner Radius System</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  {SPACING_TOKENS.map((sp) => (
                    <div key={sp.name} className="flex items-center gap-3">
                      <span className="w-32 text-xs text-[var(--foreground-secondary)]">
                        {sp.name}
                      </span>
                      <div
                        className={`h-3 rounded-full bg-[var(--primary)] ${sp.cls}`}
                      />
                    </div>
                  ))}
                </div>
                <Separator />
                <div className="flex flex-wrap items-center gap-3">
                  <div className="rounded-[9px] bg-[var(--surface)] px-3 py-2 text-xs shadow-[var(--shadow-raised-sm)]">
                    9px Control
                  </div>
                  <div className="rounded-[12px] bg-[var(--surface)] px-3 py-2 text-xs shadow-[var(--shadow-raised-sm)]">
                    12px Button/Input
                  </div>
                  <div className="rounded-[16px] bg-[var(--surface)] px-3 py-2 text-xs shadow-[var(--shadow-raised-sm)]">
                    16px Card
                  </div>
                  <div className="rounded-[20px] bg-[var(--surface)] px-3 py-2 text-xs shadow-[var(--shadow-raised-sm)]">
                    20px Dialog
                  </div>
                  <div className="flex size-10 items-center justify-center rounded-full bg-[var(--surface)] text-xs shadow-[var(--shadow-raised-sm)]">
                    Full
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* 2. Neumorphic Buttons */}
        <section className="space-y-5">
          <SectionHeader
            title="2. Neumorphic Buttons"
            description="Reference-inspired Soft 3D primary green, raised secondary, pressed inset, selected, disabled, destructive, and square/circular icon buttons."
          />
          <Card>
            <CardContent className="space-y-6 p-6">
              <div className="flex flex-wrap items-center gap-4">
                <Button
                  variant="primary"
                  onClick={() =>
                    toast({
                      title: "Primary button clicked",
                      variant: "success",
                    })
                  }
                >
                  <Plus className="size-4" aria-hidden="true" />
                  <span>Primary</span>
                </Button>
                <Button
                  variant="secondary"
                  onClick={() =>
                    toast({ title: "Secondary raised button clicked" })
                  }
                >
                  Secondary
                </Button>
                <Button
                  variant={isPressedDemo ? "pressed" : "secondary"}
                  onClick={() => setIsPressedDemo((prev) => !prev)}
                >
                  {isPressedDemo ? "Pressed (Click to Release)" : "Raised"}
                </Button>
                <Button variant="selected">
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                  <span>Selected</span>
                </Button>
                <Button variant="destructive">Destructive</Button>
                <Button variant="primary" disabled>
                  Disabled
                </Button>
              </div>

              <Separator />

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-3">
                  <IconButton shape="square" aria-label="Home square icon button">
                    <Home aria-hidden="true" />
                  </IconButton>
                  <span className="text-xs text-[var(--foreground-secondary)]">
                    Square Icon
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <IconButton
                    shape="circle"
                    aria-label="Favorite circle icon button"
                  >
                    <Heart aria-hidden="true" />
                  </IconButton>
                  <span className="text-xs text-[var(--foreground-secondary)]">
                    Circular Icon
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <IconButton
                    shape="square"
                    variant="primary"
                    aria-label="Primary green icon button"
                  >
                    <Plus aria-hidden="true" />
                  </IconButton>
                  <span className="text-xs text-[var(--foreground-secondary)]">
                    Primary Icon
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <IconButton
                    shape="circle"
                    variant="selected"
                    aria-label="Selected settings icon button"
                  >
                    <Settings aria-hidden="true" />
                  </IconButton>
                  <span className="text-xs text-[var(--foreground-secondary)]">
                    Selected Icon
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>

        {/* 3. Form Controls */}
        <section className="space-y-5">
          <SectionHeader
            title="3. Form Controls & Reference Parity"
            description="Recessed input fields, raised search bar, select dropdown, textarea, reference-accurate ON/OFF toggles, checkboxes, radio buttons, segmented control, and demo slider."
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Inputs, Search & Selection</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="ds-search">Search Bar (Raised)</Label>
                  <SearchInput
                    id="ds-search"
                    value={searchValue}
                    onChange={(e) => setSearchValue(e.target.value)}
                    onClear={() => setSearchValue("")}
                    placeholder="Search..."
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ds-input" required>
                    Standard Input (Recessed)
                  </Label>
                  <Input
                    id="ds-input"
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder="Enter counter note..."
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ds-input-error">
                    Validation Error State
                  </Label>
                  <Input
                    id="ds-input-error"
                    defaultValue="0"
                    aria-invalid="true"
                  />
                  <p className="text-xs font-medium text-[var(--destructive)]">
                    Amount must be greater than ₹0.00.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ds-select">Select Control</Label>
                  <Select
                    value={selectedCategory}
                    onValueChange={setSelectedCategory}
                  >
                    <SelectTrigger id="ds-select">
                      <SelectValue placeholder="Choose category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="yoga">Yoga</SelectItem>
                      <SelectItem value="food">Food</SelectItem>
                      <SelectItem value="treatment">Treatment</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ds-textarea">Textarea (Recessed)</Label>
                  <Textarea
                    id="ds-textarea"
                    value={notesValue}
                    onChange={(e) => setNotesValue(e.target.value)}
                    placeholder="Optional operational remarks..."
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Toggles, Checks, Radios, Tabs & Slider</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Switches */}
                <div className="flex flex-wrap items-center gap-8">
                  <div className="flex items-center gap-3">
                    <Switch
                      id="switch-off"
                      checked={switchOff}
                      onCheckedChange={setSwitchOff}
                    />
                    <Label htmlFor="switch-off">
                      Toggle ({switchOff ? "ON" : "OFF"})
                    </Label>
                  </div>
                  <div className="flex items-center gap-3">
                    <Switch
                      id="switch-on"
                      checked={switchOn}
                      onCheckedChange={setSwitchOn}
                    />
                    <Label htmlFor="switch-on">
                      Toggle ({switchOn ? "ON" : "OFF"})
                    </Label>
                  </div>
                </div>

                {/* Checkboxes */}
                <div className="flex flex-wrap items-center gap-8">
                  <div className="flex items-center gap-3">
                    <Checkbox
                      id="check-on"
                      checked={checkedPrimary}
                      onCheckedChange={(v) => setCheckedPrimary(Boolean(v))}
                    />
                    <Label htmlFor="check-on">Checked Box</Label>
                  </div>
                  <div className="flex items-center gap-3">
                    <Checkbox
                      id="check-off"
                      checked={checkedSecondary}
                      onCheckedChange={(v) => setCheckedSecondary(Boolean(v))}
                    />
                    <Label htmlFor="check-off">Unchecked Box</Label>
                  </div>
                </div>

                {/* Radio Group */}
                <div className="space-y-2">
                  <Label>Collection Mode (Radio Group)</Label>
                  <RadioGroup
                    value={radioValue}
                    onValueChange={setRadioValue}
                    className="flex flex-wrap gap-6"
                  >
                    <div className="flex items-center gap-2.5">
                      <RadioGroupItem value="individual" id="radio-ind" />
                      <Label htmlFor="radio-ind">Individual</Label>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <RadioGroupItem value="consolidated" id="radio-con" />
                      <Label htmlFor="radio-con">Consolidated</Label>
                    </div>
                  </RadioGroup>
                </div>

                {/* Segmented Tabs */}
                <div className="space-y-2">
                  <Label>Segmented Control (Tabs)</Label>
                  <Tabs defaultValue="today">
                    <TabsList>
                      <TabsTrigger value="today">Today</TabsTrigger>
                      <TabsTrigger value="week">This Week</TabsTrigger>
                      <TabsTrigger value="month">This Month</TabsTrigger>
                    </TabsList>
                    <TabsContent
                      value="today"
                      className="rounded-[12px] p-3 text-xs text-[var(--foreground-secondary)] shadow-[var(--shadow-recessed-sm)]"
                    >
                      Active segmented view: Current IST business day.
                    </TabsContent>
                    <TabsContent
                      value="week"
                      className="rounded-[12px] p-3 text-xs text-[var(--foreground-secondary)] shadow-[var(--shadow-recessed-sm)]"
                    >
                      Active segmented view: Monday–Sunday weekly range.
                    </TabsContent>
                    <TabsContent
                      value="month"
                      className="rounded-[12px] p-3 text-xs text-[var(--foreground-secondary)] shadow-[var(--shadow-recessed-sm)]"
                    >
                      Active segmented view: Current calendar month.
                    </TabsContent>
                  </Tabs>
                </div>

                {/* Slider Demo */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="ds-slider">
                      Slider (Dev Preview Only)
                    </Label>
                    <span className="text-xs font-semibold text-[var(--primary)]">
                      {sliderValue[0]}%
                    </span>
                  </div>
                  <Slider
                    id="ds-slider"
                    value={sliderValue}
                    onValueChange={setSliderValue}
                    max={100}
                    step={1}
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* 4. Application Components */}
        <section className="space-y-5">
          <SectionHeader
            title="4. Application Components & Feedback"
            description="Cards, fictional INR financial summary card, badges, alert cards, interactive dialogs, toast triggers, skeleton, empty, and error states."
          />

          <div className="grid gap-5 md:grid-cols-3">
            {/* Reference-inspired Standard Card */}
            <Card>
              <CardContent className="flex flex-col items-center p-6 text-center">
                <div className="mb-3 flex size-12 items-center justify-center rounded-[14px] bg-[var(--surface)] text-[var(--foreground-secondary)] shadow-[var(--shadow-raised-sm)]">
                  <BarChart3 className="size-6" aria-hidden="true" />
                </div>
                <h3 className="text-base font-semibold text-[var(--foreground)]">
                  Card Element
                </h3>
                <p className="mt-1 text-xs text-[var(--foreground-secondary)]">
                  Soft raised container sharing the base material.
                </p>
              </CardContent>
            </Card>

            {/* Fictional Financial Summary Card */}
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardDescription>Shared Counter (Fictional)</CardDescription>
                  <div className="flex size-8 items-center justify-center rounded-full bg-[#287653]/10 text-[var(--primary)]">
                    <IndianRupee className="size-4" aria-hidden="true" />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <AmountDisplay paise={12500000} size="xl" />
                <p className="mt-1.5 text-xs text-[var(--muted-foreground)]">
                  Showcase placeholder value · Not a live ledger total
                </p>
              </CardContent>
            </Card>

            {/* Recessed Container */}
            <Card variant="recessed">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Recessed Container</CardTitle>
                <CardDescription>
                  Inset grouping for supporting metadata & selected options.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                <StatusBadge status="open" />
                <StatusBadge status="submitted" />
                <StatusBadge status="locked" />
                <StatusBadge status="active" />
                <StatusBadge status="warning" />
                <StatusBadge status="error" />
                <Badge variant="outline">Outline</Badge>
              </CardContent>
            </Card>
          </div>

          {/* Alert Cards */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card variant="alert" tone="info">
              <CardContent className="flex items-start gap-3 p-4">
                <Info
                  className="mt-0.5 size-5 shrink-0 text-[var(--primary)]"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold text-[var(--foreground)]">
                    Informational Expense Alert
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--foreground-secondary)]">
                    Expenses deduct immediately and notify Admin for visibility
                    without approval queues.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card variant="alert" tone="warning">
              <CardContent className="flex items-start gap-3 p-4">
                <AlertTriangle
                  className="mt-0.5 size-5 shrink-0 text-[var(--warning)]"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold text-[var(--foreground)]">
                    Provisional Closing Notice
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--foreground-secondary)]">
                    Previous business day closing pending Admin verification.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Interactive Dialogs & Toasts */}
          <Card>
            <CardHeader>
              <CardTitle>Dialogs, Confirmations & Toasts</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="secondary">Open Standard Dialog</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Neumorphic Dialog</DialogTitle>
                    <DialogDescription>
                      Used for Cash In, Expense, and Handover forms in upcoming
                      phases.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="mt-4 rounded-[12px] p-3.5 text-sm text-[var(--foreground-secondary)] shadow-[var(--shadow-recessed-sm)]">
                    Consistent soft surface with upper-left lighting and high
                    contrast typography.
                  </div>
                  <DialogFooter>
                    <Button
                      variant="secondary"
                      onClick={() => setDialogOpen(false)}
                    >
                      Close
                    </Button>
                    <Button
                      variant="primary"
                      onClick={() => {
                        setDialogOpen(false);
                        toast({
                          title: "Dialog confirmed",
                          variant: "success",
                        });
                      }}
                    >
                      Save Preview
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              <ConfirmActionDialog
                trigger={<Button variant="destructive">Open Confirm Dialog</Button>}
                title="Confirm Demonstration Action"
                description="This confirmation dialog protects irreversible actions such as closing locks or handovers."
                confirmLabel="Confirm Action"
                destructive
                onConfirm={() => {
                  toast({
                    title: "Confirmed action executed",
                    description: "Demonstration callback completed.",
                    variant: "warning",
                  });
                }}
              />

              <Button
                variant="outline"
                onClick={() =>
                  toast({
                    title: "Success notification",
                    description: "Neumorphic toast triggered cleanly.",
                    variant: "success",
                  })
                }
              >
                <Sparkles className="size-4" aria-hidden="true" />
                <span>Trigger Success Toast</span>
              </Button>

              <Button
                variant="outline"
                onClick={() =>
                  toast({
                    title: "Validation alert",
                    description: "Example destructive toast notification.",
                    variant: "destructive",
                  })
                }
              >
                <ShieldAlert className="size-4" aria-hidden="true" />
                <span>Trigger Error Toast</span>
              </Button>
            </CardContent>
          </Card>

          {/* Skeleton, Empty & Error States */}
          <div className="grid gap-5 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Skeleton Loading</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
              </CardContent>
            </Card>

            <EmptyState
              title="No entries recorded"
              description="Empty state preview using recessed container and raised icon well."
            />

            <div className="space-y-3">
              <ErrorState
                title="Sample Error State"
                description="Actionable error message with accessible contrast and retry affordance."
                onRetry={() =>
                  toast({
                    title: "Retry triggered",
                    description: "Error recovery callback ran.",
                  })
                }
              />
            </div>
          </div>
        </section>
      </ResponsiveContainer>
    </main>
  );
}
