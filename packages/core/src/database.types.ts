export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      business_settings: {
        Row: {
          business_id: string
          default_labor_minutes: number
          default_low_stock: number
          default_waste_pct: number
          kwh_price: number
          labor_hour_cost: number
          target_margin: number
          updated_at: string
          usd_rate: number
          usd_rate_updated_at: string | null
        }
        Insert: {
          business_id: string
          default_labor_minutes?: number
          default_low_stock?: number
          default_waste_pct?: number
          kwh_price?: number
          labor_hour_cost?: number
          target_margin?: number
          updated_at?: string
          usd_rate?: number
          usd_rate_updated_at?: string | null
        }
        Update: {
          business_id?: string
          default_labor_minutes?: number
          default_low_stock?: number
          default_waste_pct?: number
          kwh_price?: number
          labor_hour_cost?: number
          target_margin?: number
          updated_at?: string
          usd_rate?: number
          usd_rate_updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "business_settings_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: true
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      businesses: {
        Row: {
          created_at: string
          currency: string
          id: string
          locale: string
          name: string
          timezone: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          currency?: string
          id?: string
          locale?: string
          name: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          id?: string
          locale?: string
          name?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          active: boolean
          business_id: string
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          active?: boolean
          business_id: string
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          active?: boolean
          business_id?: string
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "categories_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      colors: {
        Row: {
          active: boolean
          business_id: string
          code: string
          hex: string | null
          id: string
          name: string
        }
        Insert: {
          active?: boolean
          business_id: string
          code: string
          hex?: string | null
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          business_id?: string
          code?: string
          hex?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "colors_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_references: {
        Row: {
          currency: string
          kwh_note: string
          kwh_price: number
          labor_hour_cost: number
          updated_on: string
        }
        Insert: {
          currency: string
          kwh_note: string
          kwh_price: number
          labor_hour_cost?: number
          updated_on: string
        }
        Update: {
          currency?: string
          kwh_note?: string
          kwh_price?: number
          labor_hour_cost?: number
          updated_on?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          business_id: string
          created_at: string
          email: string | null
          id: string
          instagram: string | null
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
        }
        Insert: {
          business_id: string
          created_at?: string
          email?: string | null
          id?: string
          instagram?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          business_id?: string
          created_at?: string
          email?: string | null
          id?: string
          instagram?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      filament_brands: {
        Row: {
          active: boolean
          business_id: string
          id: string
          name: string
        }
        Insert: {
          active?: boolean
          business_id: string
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          business_id?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "filament_brands_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      legacy_totals: {
        Row: {
          business_id: string
          id: string
          label: string
          notes: string | null
          revenue: number
          units: number
          until_date: string | null
        }
        Insert: {
          business_id: string
          id?: string
          label: string
          notes?: string | null
          revenue?: number
          units?: number
          until_date?: string | null
        }
        Update: {
          business_id?: string
          id?: string
          label?: string
          notes?: string | null
          revenue?: number
          units?: number
          until_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "legacy_totals_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          active: boolean
          business_id: string
          id: string
          is_default: boolean
          name: string
        }
        Insert: {
          active?: boolean
          business_id: string
          id?: string
          is_default?: boolean
          name: string
        }
        Update: {
          active?: boolean
          business_id?: string
          id?: string
          is_default?: boolean
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      material_lots: {
        Row: {
          brand_id: string | null
          business_id: string
          color_name: string | null
          created_at: string
          id: string
          in_stock: boolean
          material_id: string
          notes: string | null
          price: number
          purchased_on: string
          quantity: number
          remaining: number | null
          supplier: string | null
        }
        Insert: {
          brand_id?: string | null
          business_id: string
          color_name?: string | null
          created_at?: string
          id?: string
          in_stock?: boolean
          material_id: string
          notes?: string | null
          price: number
          purchased_on?: string
          quantity?: number
          remaining?: number | null
          supplier?: string | null
        }
        Update: {
          brand_id?: string | null
          business_id?: string
          color_name?: string | null
          created_at?: string
          id?: string
          in_stock?: boolean
          material_id?: string
          notes?: string | null
          price?: number
          purchased_on?: string
          quantity?: number
          remaining?: number | null
          supplier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "material_lots_brand_fk"
            columns: ["business_id", "brand_id"]
            isOneToOne: false
            referencedRelation: "filament_brands"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "material_lots_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_lots_business_id_material_id_fkey"
            columns: ["business_id", "material_id"]
            isOneToOne: false
            referencedRelation: "material_unit_costs"
            referencedColumns: ["business_id", "material_id"]
          },
          {
            foreignKeyName: "material_lots_business_id_material_id_fkey"
            columns: ["business_id", "material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      materials: {
        Row: {
          active: boolean
          business_id: string
          id: string
          name: string
          technology: Database["public"]["Enums"]["print_technology"]
          unit: Database["public"]["Enums"]["material_unit"]
        }
        Insert: {
          active?: boolean
          business_id: string
          id?: string
          name: string
          technology?: Database["public"]["Enums"]["print_technology"]
          unit?: Database["public"]["Enums"]["material_unit"]
        }
        Update: {
          active?: boolean
          business_id?: string
          id?: string
          name?: string
          technology?: Database["public"]["Enums"]["print_technology"]
          unit?: Database["public"]["Enums"]["material_unit"]
        }
        Relationships: [
          {
            foreignKeyName: "materials_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          business_id: string
          created_at: string
          role: Database["public"]["Enums"]["member_role"]
          user_id: string
        }
        Insert: {
          business_id: string
          created_at?: string
          role?: Database["public"]["Enums"]["member_role"]
          user_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          role?: Database["public"]["Enums"]["member_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          business_id: string
          description: string | null
          id: string
          order_id: string
          quantity: number
          unit_price: number | null
          variant_id: string | null
        }
        Insert: {
          business_id: string
          description?: string | null
          id?: string
          order_id: string
          quantity: number
          unit_price?: number | null
          variant_id?: string | null
        }
        Update: {
          business_id?: string
          description?: string | null
          id?: string
          order_id?: string
          quantity?: number
          unit_price?: number | null
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_business_id_order_id_fkey"
            columns: ["business_id", "order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "order_items_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variant_stock"
            referencedColumns: ["business_id", "variant_id"]
          },
          {
            foreignKeyName: "order_items_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variants"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      orders: {
        Row: {
          business_id: string
          created_at: string
          created_by: string | null
          customer_id: string | null
          deposit_amount: number
          discount_amount: number
          due_on: string | null
          id: string
          notes: string | null
          number: number
          ordered_on: string
          sale_id: string | null
          status: Database["public"]["Enums"]["order_status"]
          updated_at: string
        }
        Insert: {
          business_id: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          deposit_amount?: number
          discount_amount?: number
          due_on?: string | null
          id?: string
          notes?: string | null
          number: number
          ordered_on?: string
          sale_id?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          updated_at?: string
        }
        Update: {
          business_id?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          deposit_amount?: number
          discount_amount?: number
          due_on?: string | null
          id?: string
          notes?: string | null
          number?: number
          ordered_on?: string
          sale_id?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_business_id_customer_id_fkey"
            columns: ["business_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "customer_summary"
            referencedColumns: ["business_id", "customer_id"]
          },
          {
            foreignKeyName: "orders_business_id_customer_id_fkey"
            columns: ["business_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "orders_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_business_id_sale_id_fkey"
            columns: ["business_id", "sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      payment_methods: {
        Row: {
          active: boolean
          business_id: string
          fee_fixed: number
          fee_pct: number
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          active?: boolean
          business_id: string
          fee_fixed?: number
          fee_pct?: number
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          active?: boolean
          business_id?: string
          fee_fixed?: number
          fee_pct?: number
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "payment_methods_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      price_history: {
        Row: {
          business_id: string
          changed_by: string | null
          id: number
          price: number | null
          product_id: string
          valid_from: string
          variant_id: string | null
        }
        Insert: {
          business_id: string
          changed_by?: string | null
          id?: never
          price?: number | null
          product_id: string
          valid_from?: string
          variant_id?: string | null
        }
        Update: {
          business_id?: string
          changed_by?: string | null
          id?: never
          price?: number | null
          product_id?: string
          valid_from?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "price_history_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_business_id_product_id_fkey"
            columns: ["business_id", "product_id"]
            isOneToOne: false
            referencedRelation: "product_costs"
            referencedColumns: ["business_id", "product_id"]
          },
          {
            foreignKeyName: "price_history_business_id_product_id_fkey"
            columns: ["business_id", "product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "price_history_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variant_stock"
            referencedColumns: ["business_id", "variant_id"]
          },
          {
            foreignKeyName: "price_history_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variants"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      printer_models: {
        Row: {
          brand: string
          id: string
          lifetime_hours: number
          maintenance_per_hour_usd: number | null
          model: string
          power_watts: number
          reference_price_usd: number | null
          technology: Database["public"]["Enums"]["print_technology"]
        }
        Insert: {
          brand: string
          id?: string
          lifetime_hours: number
          maintenance_per_hour_usd?: number | null
          model: string
          power_watts: number
          reference_price_usd?: number | null
          technology?: Database["public"]["Enums"]["print_technology"]
        }
        Update: {
          brand?: string
          id?: string
          lifetime_hours?: number
          maintenance_per_hour_usd?: number | null
          model?: string
          power_watts?: number
          reference_price_usd?: number | null
          technology?: Database["public"]["Enums"]["print_technology"]
        }
        Relationships: []
      }
      printers: {
        Row: {
          active: boolean
          business_id: string
          failure_pct: number
          hourly_cost_override: number | null
          hours_per_day: number
          id: string
          is_default: boolean
          lifetime_hours: number
          maintenance_per_hour: number
          model_id: string | null
          name: string
          notes: string | null
          power_watts: number
          purchase_price: number
          purchase_price_usd: number | null
          technology: Database["public"]["Enums"]["print_technology"]
        }
        Insert: {
          active?: boolean
          business_id: string
          failure_pct?: number
          hourly_cost_override?: number | null
          hours_per_day?: number
          id?: string
          is_default?: boolean
          lifetime_hours?: number
          maintenance_per_hour?: number
          model_id?: string | null
          name: string
          notes?: string | null
          power_watts?: number
          purchase_price?: number
          purchase_price_usd?: number | null
          technology?: Database["public"]["Enums"]["print_technology"]
        }
        Update: {
          active?: boolean
          business_id?: string
          failure_pct?: number
          hourly_cost_override?: number | null
          hours_per_day?: number
          id?: string
          is_default?: boolean
          lifetime_hours?: number
          maintenance_per_hour?: number
          model_id?: string | null
          name?: string
          notes?: string | null
          power_watts?: number
          purchase_price?: number
          purchase_price_usd?: number | null
          technology?: Database["public"]["Enums"]["print_technology"]
        }
        Relationships: [
          {
            foreignKeyName: "printers_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "printers_model_id_fkey"
            columns: ["model_id"]
            isOneToOne: false
            referencedRelation: "printer_models"
            referencedColumns: ["id"]
          },
        ]
      }
      product_tags: {
        Row: {
          business_id: string
          product_id: string
          tag_id: string
        }
        Insert: {
          business_id: string
          product_id: string
          tag_id: string
        }
        Update: {
          business_id?: string
          product_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_tags_business_id_product_id_fkey"
            columns: ["business_id", "product_id"]
            isOneToOne: false
            referencedRelation: "product_costs"
            referencedColumns: ["business_id", "product_id"]
          },
          {
            foreignKeyName: "product_tags_business_id_product_id_fkey"
            columns: ["business_id", "product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "product_tags_business_id_tag_id_fkey"
            columns: ["business_id", "tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      production_items: {
        Row: {
          business_id: string
          failed_quantity: number
          id: string
          location_id: string
          quantity: number
          recipe_id: string | null
          run_id: string
          variant_id: string
        }
        Insert: {
          business_id: string
          failed_quantity?: number
          id?: string
          location_id: string
          quantity: number
          recipe_id?: string | null
          run_id: string
          variant_id: string
        }
        Update: {
          business_id?: string
          failed_quantity?: number
          id?: string
          location_id?: string
          quantity?: number
          recipe_id?: string | null
          run_id?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "production_items_business_id_location_id_fkey"
            columns: ["business_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "production_items_business_id_recipe_id_fkey"
            columns: ["business_id", "recipe_id"]
            isOneToOne: false
            referencedRelation: "recipe_costs"
            referencedColumns: ["business_id", "recipe_id"]
          },
          {
            foreignKeyName: "production_items_business_id_recipe_id_fkey"
            columns: ["business_id", "recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "production_items_business_id_run_id_fkey"
            columns: ["business_id", "run_id"]
            isOneToOne: false
            referencedRelation: "production_runs"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "production_items_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variant_stock"
            referencedColumns: ["business_id", "variant_id"]
          },
          {
            foreignKeyName: "production_items_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variants"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      production_runs: {
        Row: {
          business_id: string
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          number: number
          printer_id: string | null
          produced_on: string
        }
        Insert: {
          business_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          number: number
          printer_id?: string | null
          produced_on?: string
        }
        Update: {
          business_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          number?: number
          printer_id?: string | null
          produced_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "production_runs_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_runs_business_id_printer_id_fkey"
            columns: ["business_id", "printer_id"]
            isOneToOne: false
            referencedRelation: "printer_hourly_costs"
            referencedColumns: ["business_id", "printer_id"]
          },
          {
            foreignKeyName: "production_runs_business_id_printer_id_fkey"
            columns: ["business_id", "printer_id"]
            isOneToOne: false
            referencedRelation: "printers"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      products: {
        Row: {
          active: boolean
          business_id: string
          category_id: string | null
          code: string
          color_slot_labels: string[]
          color_slots: number
          created_at: string
          default_recipe_id: string | null
          description: string | null
          id: string
          image_path: string | null
          list_price: number | null
          name: string
          notes: string | null
          source_url: string | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          business_id: string
          category_id?: string | null
          code: string
          color_slot_labels?: string[]
          color_slots?: number
          created_at?: string
          default_recipe_id?: string | null
          description?: string | null
          id?: string
          image_path?: string | null
          list_price?: number | null
          name: string
          notes?: string | null
          source_url?: string | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          business_id?: string
          category_id?: string | null
          code?: string
          color_slot_labels?: string[]
          color_slots?: number
          created_at?: string
          default_recipe_id?: string | null
          description?: string | null
          id?: string
          image_path?: string | null
          list_price?: number | null
          name?: string
          notes?: string | null
          source_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_business_id_category_id_fkey"
            columns: ["business_id", "category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "products_business_id_default_recipe_id_fkey"
            columns: ["business_id", "default_recipe_id"]
            isOneToOne: false
            referencedRelation: "recipe_costs"
            referencedColumns: ["business_id", "recipe_id"]
          },
          {
            foreignKeyName: "products_business_id_default_recipe_id_fkey"
            columns: ["business_id", "default_recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "products_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_materials: {
        Row: {
          business_id: string
          grams: number
          id: string
          material_id: string
          recipe_id: string
          waste_grams: number
        }
        Insert: {
          business_id: string
          grams: number
          id?: string
          material_id: string
          recipe_id: string
          waste_grams?: number
        }
        Update: {
          business_id?: string
          grams?: number
          id?: string
          material_id?: string
          recipe_id?: string
          waste_grams?: number
        }
        Relationships: [
          {
            foreignKeyName: "recipe_materials_business_id_material_id_fkey"
            columns: ["business_id", "material_id"]
            isOneToOne: false
            referencedRelation: "material_unit_costs"
            referencedColumns: ["business_id", "material_id"]
          },
          {
            foreignKeyName: "recipe_materials_business_id_material_id_fkey"
            columns: ["business_id", "material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "recipe_materials_business_id_recipe_id_fkey"
            columns: ["business_id", "recipe_id"]
            isOneToOne: false
            referencedRelation: "recipe_costs"
            referencedColumns: ["business_id", "recipe_id"]
          },
          {
            foreignKeyName: "recipe_materials_business_id_recipe_id_fkey"
            columns: ["business_id", "recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      recipe_supplies: {
        Row: {
          business_id: string
          id: string
          quantity: number
          recipe_id: string
          supply_id: string
        }
        Insert: {
          business_id: string
          id?: string
          quantity?: number
          recipe_id: string
          supply_id: string
        }
        Update: {
          business_id?: string
          id?: string
          quantity?: number
          recipe_id?: string
          supply_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipe_supplies_business_id_recipe_id_fkey"
            columns: ["business_id", "recipe_id"]
            isOneToOne: false
            referencedRelation: "recipe_costs"
            referencedColumns: ["business_id", "recipe_id"]
          },
          {
            foreignKeyName: "recipe_supplies_business_id_recipe_id_fkey"
            columns: ["business_id", "recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "recipe_supplies_business_id_supply_id_fkey"
            columns: ["business_id", "supply_id"]
            isOneToOne: false
            referencedRelation: "supplies"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      recipes: {
        Row: {
          active: boolean
          business_id: string
          created_at: string
          extra_cost: number
          id: string
          labor_minutes: number
          name: string
          notes: string | null
          plate_minutes: number
          printer_id: string | null
          product_id: string
          units_per_plate: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          business_id: string
          created_at?: string
          extra_cost?: number
          id?: string
          labor_minutes?: number
          name: string
          notes?: string | null
          plate_minutes?: number
          printer_id?: string | null
          product_id: string
          units_per_plate?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          business_id?: string
          created_at?: string
          extra_cost?: number
          id?: string
          labor_minutes?: number
          name?: string
          notes?: string | null
          plate_minutes?: number
          printer_id?: string | null
          product_id?: string
          units_per_plate?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipes_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipes_business_id_printer_id_fkey"
            columns: ["business_id", "printer_id"]
            isOneToOne: false
            referencedRelation: "printer_hourly_costs"
            referencedColumns: ["business_id", "printer_id"]
          },
          {
            foreignKeyName: "recipes_business_id_printer_id_fkey"
            columns: ["business_id", "printer_id"]
            isOneToOne: false
            referencedRelation: "printers"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "recipes_business_id_product_id_fkey"
            columns: ["business_id", "product_id"]
            isOneToOne: false
            referencedRelation: "product_costs"
            referencedColumns: ["business_id", "product_id"]
          },
          {
            foreignKeyName: "recipes_business_id_product_id_fkey"
            columns: ["business_id", "product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      sale_items: {
        Row: {
          business_id: string
          description: string
          id: string
          line_total: number | null
          list_price: number
          quantity: number
          sale_id: string
          unit_cost: number
          unit_price: number
          variant_id: string | null
        }
        Insert: {
          business_id: string
          description: string
          id?: string
          line_total?: number | null
          list_price?: number
          quantity: number
          sale_id: string
          unit_cost?: number
          unit_price: number
          variant_id?: string | null
        }
        Update: {
          business_id?: string
          description?: string
          id?: string
          line_total?: number | null
          list_price?: number
          quantity?: number
          sale_id?: string
          unit_cost?: number
          unit_price?: number
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_business_id_sale_id_fkey"
            columns: ["business_id", "sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "sale_items_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variant_stock"
            referencedColumns: ["business_id", "variant_id"]
          },
          {
            foreignKeyName: "sale_items_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variants"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      sales: {
        Row: {
          business_id: string
          channel_id: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          discount_amount: number
          fee_amount: number
          id: string
          location_id: string | null
          notes: string | null
          number: number
          order_id: string | null
          payment_method_id: string | null
          sold_on: string
          status: Database["public"]["Enums"]["sale_status"]
          subtotal: number
          total: number
          void_reason: string | null
          voided_at: string | null
        }
        Insert: {
          business_id: string
          channel_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          discount_amount?: number
          fee_amount?: number
          id?: string
          location_id?: string | null
          notes?: string | null
          number: number
          order_id?: string | null
          payment_method_id?: string | null
          sold_on?: string
          status?: Database["public"]["Enums"]["sale_status"]
          subtotal: number
          total: number
          void_reason?: string | null
          voided_at?: string | null
        }
        Update: {
          business_id?: string
          channel_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          discount_amount?: number
          fee_amount?: number
          id?: string
          location_id?: string | null
          notes?: string | null
          number?: number
          order_id?: string | null
          payment_method_id?: string | null
          sold_on?: string
          status?: Database["public"]["Enums"]["sale_status"]
          subtotal?: number
          total?: number
          void_reason?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_business_id_channel_id_fkey"
            columns: ["business_id", "channel_id"]
            isOneToOne: false
            referencedRelation: "sales_channels"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "sales_business_id_customer_id_fkey"
            columns: ["business_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "customer_summary"
            referencedColumns: ["business_id", "customer_id"]
          },
          {
            foreignKeyName: "sales_business_id_customer_id_fkey"
            columns: ["business_id", "customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "sales_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_business_id_location_id_fkey"
            columns: ["business_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "sales_business_id_order_id_fkey"
            columns: ["business_id", "order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "sales_business_id_payment_method_id_fkey"
            columns: ["business_id", "payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      sales_channels: {
        Row: {
          active: boolean
          business_id: string
          fee_fixed: number
          fee_pct: number
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          active?: boolean
          business_id: string
          fee_fixed?: number
          fee_pct?: number
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          active?: boolean
          business_id?: string
          fee_fixed?: number
          fee_pct?: number
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_channels_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          business_id: string
          created_at: string
          created_by: string | null
          id: number
          kind: Database["public"]["Enums"]["stock_movement_kind"]
          location_id: string
          note: string | null
          occurred_on: string
          quantity: number
          reference_id: string | null
          reference_type: string | null
          unit_cost: number | null
          variant_id: string
        }
        Insert: {
          business_id: string
          created_at?: string
          created_by?: string | null
          id?: never
          kind: Database["public"]["Enums"]["stock_movement_kind"]
          location_id: string
          note?: string | null
          occurred_on?: string
          quantity: number
          reference_id?: string | null
          reference_type?: string | null
          unit_cost?: number | null
          variant_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          created_by?: string | null
          id?: never
          kind?: Database["public"]["Enums"]["stock_movement_kind"]
          location_id?: string
          note?: string | null
          occurred_on?: string
          quantity?: number
          reference_id?: string | null
          reference_type?: string | null
          unit_cost?: number | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_business_id_location_id_fkey"
            columns: ["business_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "stock_movements_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variant_stock"
            referencedColumns: ["business_id", "variant_id"]
          },
          {
            foreignKeyName: "stock_movements_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variants"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      supplies: {
        Row: {
          active: boolean
          business_id: string
          id: string
          name: string
          notes: string | null
          unit: string
          unit_cost: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          business_id: string
          id?: string
          name: string
          notes?: string | null
          unit?: string
          unit_cost?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          business_id?: string
          id?: string
          name?: string
          notes?: string | null
          unit?: string
          unit_cost?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplies_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      tags: {
        Row: {
          business_id: string
          id: string
          name: string
          sort_order: number
          tag_group: string
        }
        Insert: {
          business_id: string
          id?: string
          name: string
          sort_order?: number
          tag_group?: string
        }
        Update: {
          business_id?: string
          id?: string
          name?: string
          sort_order?: number
          tag_group?: string
        }
        Relationships: [
          {
            foreignKeyName: "tags_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      variant_colors: {
        Row: {
          business_id: string
          color_id: string
          position: number
          variant_id: string
        }
        Insert: {
          business_id: string
          color_id: string
          position: number
          variant_id: string
        }
        Update: {
          business_id?: string
          color_id?: string
          position?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "variant_colors_business_id_color_id_fkey"
            columns: ["business_id", "color_id"]
            isOneToOne: false
            referencedRelation: "colors"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "variant_colors_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variant_stock"
            referencedColumns: ["business_id", "variant_id"]
          },
          {
            foreignKeyName: "variant_colors_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variants"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      variants: {
        Row: {
          active: boolean
          business_id: string
          created_at: string
          default_location_id: string | null
          id: string
          list_price: number | null
          low_stock_threshold: number
          notes: string | null
          product_id: string
          sku: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          business_id: string
          created_at?: string
          default_location_id?: string | null
          id?: string
          list_price?: number | null
          low_stock_threshold?: number
          notes?: string | null
          product_id: string
          sku: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          business_id?: string
          created_at?: string
          default_location_id?: string | null
          id?: string
          list_price?: number | null
          low_stock_threshold?: number
          notes?: string | null
          product_id?: string
          sku?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "variants_business_id_default_location_id_fkey"
            columns: ["business_id", "default_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "variants_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "variants_business_id_product_id_fkey"
            columns: ["business_id", "product_id"]
            isOneToOne: false
            referencedRelation: "product_costs"
            referencedColumns: ["business_id", "product_id"]
          },
          {
            foreignKeyName: "variants_business_id_product_id_fkey"
            columns: ["business_id", "product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
    }
    Views: {
      customer_summary: {
        Row: {
          business_id: string | null
          created_at: string | null
          customer_id: string | null
          email: string | null
          instagram: string | null
          last_purchase_on: string | null
          name: string | null
          notes: string | null
          open_orders: number | null
          phone: string | null
          purchases: number | null
          total_spent: number | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      material_unit_costs: {
        Row: {
          business_id: string | null
          lots_in_stock: number | null
          material_id: string | null
          name: string | null
          remaining: number | null
          unit: Database["public"]["Enums"]["material_unit"] | null
          unit_cost: number | null
        }
        Relationships: [
          {
            foreignKeyName: "materials_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      printer_hourly_costs: {
        Row: {
          amortization_per_hour: number | null
          business_id: string | null
          energy_per_hour: number | null
          failure_per_hour: number | null
          hourly_cost: number | null
          is_default: boolean | null
          is_overridden: boolean | null
          maintenance_per_hour: number | null
          missing_usd_rate: boolean | null
          name: string | null
          printer_id: string | null
          purchase_price_local: number | null
        }
        Relationships: [
          {
            foreignKeyName: "printers_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      product_costs: {
        Row: {
          business_id: string | null
          code: string | null
          list_price: number | null
          margin: number | null
          name: string | null
          product_id: string | null
          recipe_id: string | null
          suggested_price: number | null
          unit_cost: number | null
        }
        Relationships: [
          {
            foreignKeyName: "products_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      product_sales: {
        Row: {
          business_id: string | null
          cost: number | null
          gross_amount: number | null
          month: string | null
          net_amount: number | null
          product_id: string | null
          units: number | null
        }
        Relationships: []
      }
      recipe_costs: {
        Row: {
          business_id: string | null
          extra_cost: number | null
          grams: number | null
          labor_cost: number | null
          machine_cost: number | null
          material_cost: number | null
          minutes_per_unit: number | null
          name: string | null
          printer_id: string | null
          product_id: string | null
          recipe_id: string | null
          supplies_cost: number | null
          total_cost: number | null
        }
        Relationships: [
          {
            foreignKeyName: "recipes_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipes_business_id_product_id_fkey"
            columns: ["business_id", "product_id"]
            isOneToOne: false
            referencedRelation: "product_costs"
            referencedColumns: ["business_id", "product_id"]
          },
          {
            foreignKeyName: "recipes_business_id_product_id_fkey"
            columns: ["business_id", "product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      sale_lines: {
        Row: {
          business_id: string | null
          category_id: string | null
          channel_id: string | null
          cost: number | null
          customer_id: string | null
          description: string | null
          fee_amount: number | null
          gross_amount: number | null
          id: string | null
          main_color_id: string | null
          month: string | null
          net_amount: number | null
          payment_method_id: string | null
          product_id: string | null
          quantity: number | null
          sale_id: string | null
          sale_number: number | null
          sold_on: string | null
          variant_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variant_stock"
            referencedColumns: ["business_id", "variant_id"]
          },
          {
            foreignKeyName: "sale_items_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variants"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      sales_monthly: {
        Row: {
          business_id: string | null
          cost: number | null
          discounts: number | null
          fees: number | null
          gross_profit: number | null
          month: string | null
          net_profit: number | null
          operations: number | null
          revenue: number | null
          subtotal: number | null
          units: number | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_by_location: {
        Row: {
          business_id: string | null
          location_id: string | null
          on_hand: number | null
          variant_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_business_id_location_id_fkey"
            columns: ["business_id", "location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["business_id", "id"]
          },
          {
            foreignKeyName: "stock_movements_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variant_stock"
            referencedColumns: ["business_id", "variant_id"]
          },
          {
            foreignKeyName: "stock_movements_business_id_variant_id_fkey"
            columns: ["business_id", "variant_id"]
            isOneToOne: false
            referencedRelation: "variants"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
      variant_stock: {
        Row: {
          active: boolean | null
          available: number | null
          business_id: string | null
          category_id: string | null
          category_name: string | null
          color_ids: string[] | null
          colors: string | null
          last_production_on: string | null
          last_sale_on: string | null
          list_price: number | null
          low_stock_threshold: number | null
          on_hand: number | null
          produced: number | null
          product_code: string | null
          product_id: string | null
          product_name: string | null
          reserved: number | null
          sku: string | null
          sold: number | null
          status: string | null
          to_print: number | null
          variant_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "variants_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "variants_business_id_product_id_fkey"
            columns: ["business_id", "product_id"]
            isOneToOne: false
            referencedRelation: "product_costs"
            referencedColumns: ["business_id", "product_id"]
          },
          {
            foreignKeyName: "variants_business_id_product_id_fkey"
            columns: ["business_id", "product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["business_id", "id"]
          },
        ]
      }
    }
    Functions: {
      adjust_stock: {
        Args: {
          p_business_id: string
          p_kind?: Database["public"]["Enums"]["stock_movement_kind"]
          p_location_id?: string
          p_note?: string
          p_quantity: number
          p_variant_id: string
        }
        Returns: undefined
      }
      create_product_with_recipe: {
        Args: {
          p_business_id: string
          p_product: Json
          p_recipe: Json
          p_tag_ids?: string[]
          p_with_variant?: boolean
        }
        Returns: string
      }
      create_business: {
        Args: {
          p_currency?: string
          p_locale?: string
          p_name: string
          p_timezone?: string
        }
        Returns: string
      }
      deliver_order: {
        Args: {
          p_channel_id?: string
          p_location_id?: string
          p_order_id: string
          p_payment_method_id?: string
          p_sold_on?: string
        }
        Returns: Json
      }
      ensure_variant: {
        Args: {
          p_business_id: string
          p_color_ids?: string[]
          p_product_id: string
        }
        Returns: string
      }
      import_workbook: {
        Args: { p_business_id: string; p_data: Json }
        Returns: Json
      }
      register_production: {
        Args: {
          p_business_id: string
          p_items: Json
          p_location_id?: string
          p_notes?: string
          p_printer_id?: string
          p_produced_on?: string
        }
        Returns: string
      }
      register_sale: {
        Args: { p_business_id: string; p_sale: Json }
        Returns: Json
      }
      transfer_stock: {
        Args: {
          p_business_id: string
          p_from_location_id: string
          p_note?: string
          p_quantity: number
          p_to_location_id: string
          p_variant_id: string
        }
        Returns: undefined
      }
      void_sale: {
        Args: { p_reason?: string; p_sale_id: string }
        Returns: undefined
      }
    }
    Enums: {
      material_unit: "g" | "ml"
      member_role: "owner" | "admin" | "operator"
      order_status:
        | "pending"
        | "in_production"
        | "ready"
        | "delivered"
        | "cancelled"
      print_technology: "fdm" | "resin"
      sale_status: "completed" | "voided"
      stock_movement_kind:
        | "initial"
        | "production"
        | "sale"
        | "sale_void"
        | "return"
        | "adjustment"
        | "waste"
        | "transfer"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      material_unit: ["g", "ml"],
      member_role: ["owner", "admin", "operator"],
      order_status: [
        "pending",
        "in_production",
        "ready",
        "delivered",
        "cancelled",
      ],
      print_technology: ["fdm", "resin"],
      sale_status: ["completed", "voided"],
      stock_movement_kind: [
        "initial",
        "production",
        "sale",
        "sale_void",
        "return",
        "adjustment",
        "waste",
        "transfer",
      ],
    },
  },
} as const
