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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_links: {
        Row: {
          key: string
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          url: string
        }
        Update: {
          key?: string
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      alias_orders: {
        Row: {
          access_revoked_at: string | null
          access_token_hash: string
          alias_id: string | null
          buyer_email: string
          claimed_at: string | null
          created_at: string
          currency: string
          duration_hours: number
          error_message: string | null
          fulfillment_status: string
          id: string
          payment_provider: string
          payment_status: string
          price_cents: number
          rampex_link_id: string | null
          terms_accepted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_revoked_at?: string | null
          access_token_hash: string
          alias_id?: string | null
          buyer_email: string
          claimed_at?: string | null
          created_at?: string
          currency?: string
          duration_hours: number
          error_message?: string | null
          fulfillment_status?: string
          id?: string
          payment_provider?: string
          payment_status?: string
          price_cents: number
          rampex_link_id?: string | null
          terms_accepted_at: string
          updated_at?: string
        }
        Update: {
          access_revoked_at?: string | null
          access_token_hash?: string
          alias_id?: string | null
          buyer_email?: string
          claimed_at?: string | null
          created_at?: string
          currency?: string
          duration_hours?: number
          error_message?: string | null
          fulfillment_status?: string
          id?: string
          payment_provider?: string
          payment_status?: string
          price_cents?: number
          rampex_link_id?: string | null
          terms_accepted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "alias_orders_alias_id_fkey"
            columns: ["alias_id"]
            isOneToOne: false
            referencedRelation: "email_aliases"
            referencedColumns: ["id"]
          },
        ]
      }
      alias_prices: {
        Row: {
          duration_hours: number
          price_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          duration_hours: number
          price_cents: number
          updated_at?: string
        }
        Update: {
          duration_hours?: number
          price_cents?: number
          updated_at?: string
        }
        Relationships: []
      }
      customer_credit_entries: {
        Row: {
          amount_cents: number
          balance_after_cents: number
          created_at: string
          customer_id: string
          id: string
          item_label: string
          request: string
          target: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          balance_after_cents: number
          created_at?: string
          customer_id: string
          id?: string
          item_label: string
          request: string
          target: string
        }
        Update: {
          amount_cents?: number
          balance_after_cents?: number
          created_at?: string
          customer_id?: string
          id?: string
          item_label?: string
          request?: string
          target?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_credit_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "esim_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_numbers: {
        Row: {
          created_at: string
          customer_id: string
          customer_request: string | null
          customer_requested_at: string | null
          id: string
          note: string | null
          phone_number: string
          plan_label: string | null
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          customer_request?: string | null
          customer_requested_at?: string | null
          id?: string
          note?: string | null
          phone_number: string
          plan_label?: string | null
          valid_until?: string | null
        }
        Update: {
          created_at?: string
          customer_id?: string
          customer_request?: string | null
          customer_requested_at?: string | null
          id?: string
          note?: string | null
          phone_number?: string
          plan_label?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_numbers_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "esim_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_topup_checked_codes: {
        Row: {
          checked_at: string
          code_hash: string
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          code_hash: string
        }
        Update: {
          checked_at?: string
          code_hash?: string
        }
        Relationships: []
      }
      customer_topup_income: {
        Row: {
          amount_cents: number
          code: string | null
          code_end: string
          created_at: string
          customer_id: string | null
          customer_name: string
          handed_in_at: string
          id: string
          redeemed_at: string | null
          stated_cents: number
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          code?: string | null
          code_end: string
          created_at?: string
          customer_id?: string | null
          customer_name: string
          handed_in_at: string
          id?: string
          redeemed_at?: string | null
          stated_cents: number
        }
        Update: {
          amount_cents?: number
          code?: string | null
          code_end?: string
          created_at?: string
          customer_id?: string | null
          customer_name?: string
          handed_in_at?: string
          id?: string
          redeemed_at?: string | null
          stated_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "customer_topup_income_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "esim_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_topups: {
        Row: {
          amount_cents: number
          code: string
          created_at: string
          customer_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          code: string
          created_at?: string
          customer_id: string
          id?: string
        }
        Update: {
          amount_cents?: number
          code?: string
          created_at?: string
          customer_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_topups_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "esim_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      email_aliases: {
        Row: {
          address: string
          created_at: string
          customer_id: string | null
          expires_at: string | null
          id: string
          note: string | null
          sl_alias_id: number | null
          valid_until: string
        }
        ComputedFields: never
        Insert: {
          address: string
          created_at?: string
          customer_id?: string | null
          expires_at?: string | null
          id?: string
          note?: string | null
          sl_alias_id?: number | null
          valid_until: string
        }
        Update: {
          address?: string
          created_at?: string
          customer_id?: string | null
          expires_at?: string | null
          id?: string
          note?: string | null
          sl_alias_id?: number | null
          valid_until?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_aliases_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "esim_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      esim_customer_orders: {
        Row: {
          created_at: string
          customer_id: string
          id: string
          item_label: string
          kind: string
          note: string | null
          price_cents: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          id?: string
          item_label: string
          kind: string
          note?: string | null
          price_cents?: number | null
        }
        Update: {
          created_at?: string
          customer_id?: string
          id?: string
          item_label?: string
          kind?: string
          note?: string | null
          price_cents?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "esim_customer_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "esim_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      esim_customer_sims: {
        Row: {
          created_at: string
          customer_id: string
          customer_request: string | null
          customer_requested_at: string | null
          iccid: string
          id: string
          note: string | null
          plan_label: string | null
          provider: string
          provider_ref: Json | null
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          customer_request?: string | null
          customer_requested_at?: string | null
          iccid: string
          id?: string
          note?: string | null
          plan_label?: string | null
          provider?: string
          provider_ref?: Json | null
          valid_until?: string | null
        }
        Update: {
          created_at?: string
          customer_id?: string
          customer_request?: string | null
          customer_requested_at?: string | null
          iccid?: string
          id?: string
          note?: string | null
          plan_label?: string | null
          provider?: string
          provider_ref?: Json | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "esim_customer_sims_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "esim_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      esim_customers: {
        Row: {
          access_created_at: string | null
          access_token_hash: string | null
          created_at: string
          credit_cents: number
          email: string | null
          id: string
          installfux_id: string | null
          name: string
          note: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_created_at?: string | null
          access_token_hash?: string | null
          created_at?: string
          credit_cents?: number
          email?: string | null
          id?: string
          installfux_id?: string | null
          name: string
          note?: string | null
          updated_at?: string
        }
        Update: {
          access_created_at?: string | null
          access_token_hash?: string | null
          created_at?: string
          credit_cents?: number
          email?: string | null
          id?: string
          installfux_id?: string | null
          name?: string
          note?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      esim_orders: {
        Row: {
          access_revoked_at: string | null
          access_token_hash: string
          buyer_email: string
          claimed_at: string | null
          cost_cents: number
          created_at: string
          currency: string
          days: number
          error_message: string | null
          fulfillment_status: string
          gb: number | null
          iccid: string | null
          id: string
          payment_provider: string
          payment_status: string
          plan_id: string
          price_cents: number
          provider: string
          provider_ref: Json | null
          rampex_link_id: string | null
          region: string
          terms_accepted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_revoked_at?: string | null
          access_token_hash: string
          buyer_email: string
          claimed_at?: string | null
          cost_cents: number
          created_at?: string
          currency?: string
          days: number
          error_message?: string | null
          fulfillment_status?: string
          gb?: number | null
          iccid?: string | null
          id?: string
          payment_provider?: string
          payment_status?: string
          plan_id: string
          price_cents: number
          provider?: string
          provider_ref?: Json | null
          rampex_link_id?: string | null
          region: string
          terms_accepted_at: string
          updated_at?: string
        }
        Update: {
          access_revoked_at?: string | null
          access_token_hash?: string
          buyer_email?: string
          claimed_at?: string | null
          cost_cents?: number
          created_at?: string
          currency?: string
          days?: number
          error_message?: string | null
          fulfillment_status?: string
          gb?: number | null
          iccid?: string | null
          id?: string
          payment_provider?: string
          payment_status?: string
          plan_id?: string
          price_cents?: number
          provider?: string
          provider_ref?: Json | null
          rampex_link_id?: string | null
          region?: string
          terms_accepted_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      esim_plan_settings: {
        Row: {
          hidden: boolean
          plan_id: string
          price_cents: number | null
          provider: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          hidden?: boolean
          plan_id: string
          price_cents?: number | null
          provider?: string
          updated_at?: string
        }
        Update: {
          hidden?: boolean
          plan_id?: string
          price_cents?: number | null
          provider?: string
          updated_at?: string
        }
        Relationships: []
      }
      firsty_payment_refs: {
        Row: {
          created_at: string
          esim_reference: string
          payment_id: string
          profile_reference: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          esim_reference: string
          payment_id: string
          profile_reference: string
        }
        Update: {
          created_at?: string
          esim_reference?: string
          payment_id?: string
          profile_reference?: string
        }
        Relationships: []
      }
      offers: {
        Row: {
          active: boolean
          cost_usd: number
          country_code: string
          country_name: string
          created_at: string
          currency: string
          duration: string
          duration_label: string
          id: string
          number_type: string
          price_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          cost_usd: number
          country_code: string
          country_name: string
          created_at?: string
          currency?: string
          duration: string
          duration_label: string
          id?: string
          number_type: string
          price_cents: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          cost_usd?: number
          country_code?: string
          country_name?: string
          created_at?: string
          currency?: string
          duration?: string
          duration_label?: string
          id?: string
          number_type?: string
          price_cents?: number
          updated_at?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          access_revoked_at: string | null
          access_token_hash: string
          admin_note: string | null
          buyer_email: string
          charged_usd: number | null
          country_code: string
          country_name: string
          created_at: string
          currency: string
          duration: string
          duration_label: string
          environment: string
          error_code: string | null
          error_message: string | null
          fulfillment_status: string
          id: string
          idempotency_key: string
          number_expires_at: string | null
          number_type: string
          offer_id: string | null
          payment_provider: string
          payment_status: string
          phone_number: string | null
          price_cents: number
          provider_number_id: number | null
          purchased_at: string | null
          rampex_link_id: string | null
          stripe_session_id: string | null
          terms_accepted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_revoked_at?: string | null
          access_token_hash: string
          admin_note?: string | null
          buyer_email: string
          charged_usd?: number | null
          country_code: string
          country_name: string
          created_at?: string
          currency: string
          duration: string
          duration_label: string
          environment: string
          error_code?: string | null
          error_message?: string | null
          fulfillment_status?: string
          id?: string
          idempotency_key?: string
          number_expires_at?: string | null
          number_type: string
          offer_id?: string | null
          payment_provider?: string
          payment_status?: string
          phone_number?: string | null
          price_cents: number
          provider_number_id?: number | null
          purchased_at?: string | null
          rampex_link_id?: string | null
          stripe_session_id?: string | null
          terms_accepted_at: string
          updated_at?: string
        }
        Update: {
          access_revoked_at?: string | null
          access_token_hash?: string
          admin_note?: string | null
          buyer_email?: string
          charged_usd?: number | null
          country_code?: string
          country_name?: string
          created_at?: string
          currency?: string
          duration?: string
          duration_label?: string
          environment?: string
          error_code?: string | null
          error_message?: string | null
          fulfillment_status?: string
          id?: string
          idempotency_key?: string
          number_expires_at?: string | null
          number_type?: string
          offer_id?: string | null
          payment_provider?: string
          payment_status?: string
          phone_number?: string | null
          price_cents?: number
          provider_number_id?: number | null
          purchased_at?: string | null
          rampex_link_id?: string | null
          stripe_session_id?: string | null
          terms_accepted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_offer_id_fkey"
            columns: ["offer_id"]
            isOneToOne: false
            referencedRelation: "offers"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          environment: string
          event_id: string
          event_type: string
          order_id: string | null
          received_at: string
        }
        ComputedFields: never
        Insert: {
          environment: string
          event_id: string
          event_type: string
          order_id?: string | null
          received_at?: string
        }
        Update: {
          environment?: string
          event_id?: string
          event_type?: string
          order_id?: string | null
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      whitelabel_inquiries: {
        Row: {
          company: string | null
          created_at: string
          domain: string
          email: string
          id: string
          message: string | null
          name: string
          request_hash: string
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          domain: string
          email: string
          id?: string
          message?: string | null
          name: string
          request_hash: string
        }
        Update: {
          company?: string | null
          created_at?: string
          domain?: string
          email?: string
          id?: string
          message?: string | null
          name?: string
          request_hash?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      book_customer_topup: {
        Args: { _amount_cents: number; _id: string }
        Returns: string
      }
      claim_first_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      discard_customer_topup: { Args: { _id: string }; Returns: undefined }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      mark_customer_topup_redeemed: { Args: { _id: string }; Returns: string }
      settle_customer_wish: {
        Args: { _amount_cents: number; _id: string; _target: string }
        Returns: string
      }
      topup_code_hash: { Args: { _code: string }; Returns: string }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
