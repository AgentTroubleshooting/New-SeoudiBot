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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      agent_credentials: {
        Row: {
          agent_id: string
          agent_name: string
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          lob: string | null
          password_hash: string
          role: string
          updated_at: string
          username: string
        }
        Insert: {
          agent_id: string
          agent_name: string
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          lob?: string | null
          password_hash: string
          role?: string
          updated_at?: string
          username: string
        }
        Update: {
          agent_id?: string
          agent_name?: string
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          lob?: string | null
          password_hash?: string
          role?: string
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      ai_usage_logs: {
        Row: {
          created_at: string
          employee_id: string | null
          employee_name: string | null
          function_name: string
          id: string
          tokens_used: number | null
        }
        Insert: {
          created_at?: string
          employee_id?: string | null
          employee_name?: string | null
          function_name: string
          id?: string
          tokens_used?: number | null
        }
        Update: {
          created_at?: string
          employee_id?: string | null
          employee_name?: string | null
          function_name?: string
          id?: string
          tokens_used?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          id: string
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          id?: string
          key: string
          updated_at?: string
          value?: Json
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      branch_chat_feedback: {
        Row: {
          admin_reply: string | null
          admin_reply_at: string | null
          answer: string
          created_at: string
          employee_code: string | null
          employee_name: string | null
          id: string
          message_id: string | null
          question: string
          reply_read_at: string | null
          session_id: string | null
          user_note: string | null
        }
        Insert: {
          admin_reply?: string | null
          admin_reply_at?: string | null
          answer: string
          created_at?: string
          employee_code?: string | null
          employee_name?: string | null
          id?: string
          message_id?: string | null
          question: string
          reply_read_at?: string | null
          session_id?: string | null
          user_note?: string | null
        }
        Update: {
          admin_reply?: string | null
          admin_reply_at?: string | null
          answer?: string
          created_at?: string
          employee_code?: string | null
          employee_name?: string | null
          id?: string
          message_id?: string | null
          question?: string
          reply_read_at?: string | null
          session_id?: string | null
          user_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "branch_chat_feedback_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "branch_chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      branch_chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          session_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          session_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "branch_chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "branch_chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      branch_chat_sessions: {
        Row: {
          employee_code: string | null
          employee_name: string | null
          id: string
          started_at: string
          total_messages: number | null
        }
        Insert: {
          employee_code?: string | null
          employee_name?: string | null
          id?: string
          started_at?: string
          total_messages?: number | null
        }
        Update: {
          employee_code?: string | null
          employee_name?: string | null
          id?: string
          started_at?: string
          total_messages?: number | null
        }
        Relationships: []
      }
      branch_regions: {
        Row: {
          branch: string
          created_at: string
          delivery_times: Json | null
          governorate: string
          id: string
          neighborhood: string
          region: string
          search_text_normalized: string | null
          source: string | null
        }
        Insert: {
          branch?: string
          created_at?: string
          delivery_times?: Json | null
          governorate?: string
          id?: string
          neighborhood?: string
          region?: string
          search_text_normalized?: string | null
          source?: string | null
        }
        Update: {
          branch?: string
          created_at?: string
          delivery_times?: Json | null
          governorate?: string
          id?: string
          neighborhood?: string
          region?: string
          search_text_normalized?: string | null
          source?: string | null
        }
        Relationships: []
      }
      chat_feedback: {
        Row: {
          admin_reply: string | null
          admin_reply_at: string | null
          answer: string
          created_at: string
          employee_code: string | null
          employee_id: string | null
          employee_name: string | null
          id: string
          message_id: string | null
          question: string
          reply_read_at: string | null
          session_id: string | null
          user_note: string | null
        }
        Insert: {
          admin_reply?: string | null
          admin_reply_at?: string | null
          answer: string
          created_at?: string
          employee_code?: string | null
          employee_id?: string | null
          employee_name?: string | null
          id?: string
          message_id?: string | null
          question: string
          reply_read_at?: string | null
          session_id?: string | null
          user_note?: string | null
        }
        Update: {
          admin_reply?: string | null
          admin_reply_at?: string | null
          answer?: string
          created_at?: string
          employee_code?: string | null
          employee_id?: string | null
          employee_name?: string | null
          id?: string
          message_id?: string | null
          question?: string
          reply_read_at?: string | null
          session_id?: string | null
          user_note?: string | null
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          session_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          session_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_sessions: {
        Row: {
          employee_code: string | null
          employee_id: string | null
          employee_name: string | null
          ended_at: string | null
          id: string
          started_at: string
          total_messages: number | null
        }
        Insert: {
          employee_code?: string | null
          employee_id?: string | null
          employee_name?: string | null
          ended_at?: string | null
          id?: string
          started_at?: string
          total_messages?: number | null
        }
        Update: {
          employee_code?: string | null
          employee_id?: string | null
          employee_name?: string | null
          ended_at?: string | null
          id?: string
          started_at?: string
          total_messages?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_sessions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_updates: {
        Row: {
          content: string
          created_at: string
          created_by: string
          created_by_name: string
          id: string
          is_visible: boolean
          sort_order: number
          updated_at: string
        }
        Insert: {
          content: string
          created_at?: string
          created_by: string
          created_by_name: string
          id?: string
          is_visible?: boolean
          sort_order?: number
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string
          created_by_name?: string
          id?: string
          is_visible?: boolean
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      daily_updates_audit: {
        Row: {
          action: string
          id: string
          new_content: string | null
          old_content: string | null
          performed_at: string
          performed_by: string
          performed_by_name: string
          update_id: string | null
        }
        Insert: {
          action: string
          id?: string
          new_content?: string | null
          old_content?: string | null
          performed_at?: string
          performed_by: string
          performed_by_name: string
          update_id?: string | null
        }
        Update: {
          action?: string
          id?: string
          new_content?: string | null
          old_content?: string | null
          performed_at?: string
          performed_by?: string
          performed_by_name?: string
          update_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "daily_updates_audit_update_id_fkey"
            columns: ["update_id"]
            isOneToOne: false
            referencedRelation: "daily_updates"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          created_at: string
          employee_code: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          employee_code?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          employee_code?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      faq_categories: {
        Row: {
          category_key: string
          created_at: string
          icon: string
          id: string
          is_active: boolean
          label: string
          questions: Json
          sort_order: number
          updated_at: string
        }
        Insert: {
          category_key: string
          created_at?: string
          icon?: string
          id?: string
          is_active?: boolean
          label: string
          questions?: Json
          sort_order?: number
          updated_at?: string
        }
        Update: {
          category_key?: string
          created_at?: string
          icon?: string
          id?: string
          is_active?: boolean
          label?: string
          questions?: Json
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      knowledge_base: {
        Row: {
          aliases: string[] | null
          category: string
          channel: string | null
          content: string
          created_at: string
          entities: string[] | null
          id: string
          intent_type: string | null
          is_active: boolean | null
          is_seasonal: boolean | null
          keywords: string[] | null
          priority: number | null
          title: string
          topic_id: string | null
          updated_at: string
        }
        Insert: {
          aliases?: string[] | null
          category: string
          channel?: string | null
          content: string
          created_at?: string
          entities?: string[] | null
          id?: string
          intent_type?: string | null
          is_active?: boolean | null
          is_seasonal?: boolean | null
          keywords?: string[] | null
          priority?: number | null
          title: string
          topic_id?: string | null
          updated_at?: string
        }
        Update: {
          aliases?: string[] | null
          category?: string
          channel?: string | null
          content?: string
          created_at?: string
          entities?: string[] | null
          id?: string
          intent_type?: string | null
          is_active?: boolean | null
          is_seasonal?: boolean | null
          keywords?: string[] | null
          priority?: number | null
          title?: string
          topic_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      magazine_chat_feedback: {
        Row: {
          answer: string
          created_at: string
          employee_code: string | null
          employee_name: string | null
          id: string
          message_id: string | null
          question: string
          session_id: string | null
          user_note: string | null
        }
        Insert: {
          answer: string
          created_at?: string
          employee_code?: string | null
          employee_name?: string | null
          id?: string
          message_id?: string | null
          question: string
          session_id?: string | null
          user_note?: string | null
        }
        Update: {
          answer?: string
          created_at?: string
          employee_code?: string | null
          employee_name?: string | null
          id?: string
          message_id?: string | null
          question?: string
          session_id?: string | null
          user_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "magazine_chat_feedback_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "magazine_chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      magazine_chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          session_id: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          session_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "magazine_chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "magazine_chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      magazine_chat_sessions: {
        Row: {
          employee_code: string | null
          employee_name: string | null
          id: string
          magazine_id: string | null
          started_at: string
          total_messages: number | null
        }
        Insert: {
          employee_code?: string | null
          employee_name?: string | null
          id?: string
          magazine_id?: string | null
          started_at?: string
          total_messages?: number | null
        }
        Update: {
          employee_code?: string | null
          employee_name?: string | null
          id?: string
          magazine_id?: string | null
          started_at?: string
          total_messages?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "magazine_chat_sessions_magazine_id_fkey"
            columns: ["magazine_id"]
            isOneToOne: false
            referencedRelation: "magazines"
            referencedColumns: ["id"]
          },
        ]
      }
      magazine_products: {
        Row: {
          additional_info: string | null
          category: string | null
          created_at: string
          description: string | null
          id: string
          magazine_id: string
          page_number: number | null
          price_after_discount: string | null
          price_before_discount: string | null
          product_name: string
          search_text_normalized: string | null
        }
        Insert: {
          additional_info?: string | null
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          magazine_id: string
          page_number?: number | null
          price_after_discount?: string | null
          price_before_discount?: string | null
          product_name: string
          search_text_normalized?: string | null
        }
        Update: {
          additional_info?: string | null
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          magazine_id?: string
          page_number?: number | null
          price_after_discount?: string | null
          price_before_discount?: string | null
          product_name?: string
          search_text_normalized?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "magazine_products_magazine_id_fkey"
            columns: ["magazine_id"]
            isOneToOne: false
            referencedRelation: "magazines"
            referencedColumns: ["id"]
          },
        ]
      }
      magazines: {
        Row: {
          cover_url: string | null
          created_at: string
          description: string | null
          extraction_status: string | null
          file_url: string
          id: string
          is_active: boolean
          skipped_pages: Json
          title: string
          updated_at: string
        }
        Insert: {
          cover_url?: string | null
          created_at?: string
          description?: string | null
          extraction_status?: string | null
          file_url: string
          id?: string
          is_active?: boolean
          skipped_pages?: Json
          title?: string
          updated_at?: string
        }
        Update: {
          cover_url?: string | null
          created_at?: string
          description?: string | null
          extraction_status?: string | null
          file_url?: string
          id?: string
          is_active?: boolean
          skipped_pages?: Json
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      question_analytics: {
        Row: {
          correct_count: number
          created_at: string
          id: string
          question_text: string
          times_asked: number
          topic: string
          updated_at: string
          wrong_count: number
        }
        Insert: {
          correct_count?: number
          created_at?: string
          id?: string
          question_text: string
          times_asked?: number
          topic: string
          updated_at?: string
          wrong_count?: number
        }
        Update: {
          correct_count?: number
          created_at?: string
          id?: string
          question_text?: string
          times_asked?: number
          topic?: string
          updated_at?: string
          wrong_count?: number
        }
        Relationships: []
      }
      quiz_results: {
        Row: {
          answers: Json
          created_at: string
          employee_id: string | null
          id: string
          score: number
          time_taken_seconds: number | null
          topic: string
          total_questions: number
        }
        Insert: {
          answers?: Json
          created_at?: string
          employee_id?: string | null
          id?: string
          score: number
          time_taken_seconds?: number | null
          topic: string
          total_questions: number
        }
        Update: {
          answers?: Json
          created_at?: string
          employee_id?: string | null
          id?: string
          score?: number
          time_taken_seconds?: number | null
          topic?: string
          total_questions?: number
        }
        Relationships: [
          {
            foreignKeyName: "quiz_results_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      simulation_sessions: {
        Row: {
          created_at: string
          employee_id: string | null
          evaluation: Json | null
          id: string
          messages: Json
          scenario_type: string | null
          score: number | null
          simulation_type: string
          topic: string
        }
        Insert: {
          created_at?: string
          employee_id?: string | null
          evaluation?: Json | null
          id?: string
          messages?: Json
          scenario_type?: string | null
          score?: number | null
          simulation_type: string
          topic: string
        }
        Update: {
          created_at?: string
          employee_id?: string | null
          evaluation?: Json | null
          id?: string
          messages?: Json
          scenario_type?: string | null
          score?: number | null
          simulation_type?: string
          topic?: string
        }
        Relationships: [
          {
            foreignKeyName: "simulation_sessions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          created_at: string
          id: string
          leader_id: string
          member_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          leader_id: string
          member_id: string
        }
        Update: {
          created_at?: string
          id?: string
          leader_id?: string
          member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_leader_id_fkey"
            columns: ["leader_id"]
            isOneToOne: false
            referencedRelation: "agent_credentials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "agent_credentials"
            referencedColumns: ["id"]
          },
        ]
      }
      test_attempts: {
        Row: {
          agent_id: string
          agent_name: string
          answers_data: Json
          completed_at: string | null
          correct_count: number | null
          id: string
          no_answer_count: number | null
          questions_data: Json
          review_confirmed: boolean | null
          review_confirmed_at: string | null
          reviewed_at: string | null
          score: number | null
          started_at: string
          status: string | null
          total_questions: number | null
          wrong_count: number | null
        }
        Insert: {
          agent_id: string
          agent_name: string
          answers_data?: Json
          completed_at?: string | null
          correct_count?: number | null
          id?: string
          no_answer_count?: number | null
          questions_data?: Json
          review_confirmed?: boolean | null
          review_confirmed_at?: string | null
          reviewed_at?: string | null
          score?: number | null
          started_at?: string
          status?: string | null
          total_questions?: number | null
          wrong_count?: number | null
        }
        Update: {
          agent_id?: string
          agent_name?: string
          answers_data?: Json
          completed_at?: string | null
          correct_count?: number | null
          id?: string
          no_answer_count?: number | null
          questions_data?: Json
          review_confirmed?: boolean | null
          review_confirmed_at?: string | null
          reviewed_at?: string | null
          score?: number | null
          started_at?: string
          status?: string | null
          total_questions?: number | null
          wrong_count?: number | null
        }
        Relationships: []
      }
      test_questions: {
        Row: {
          category: string | null
          correct_answer: string
          created_at: string
          id: string
          is_active: boolean | null
          lob: string[] | null
          option_a: string
          option_b: string
          option_c: string
          option_d: string
          option_e: string
          question_text: string
          question_type: string
          time_override: number | null
        }
        Insert: {
          category?: string | null
          correct_answer: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          lob?: string[] | null
          option_a: string
          option_b: string
          option_c: string
          option_d: string
          option_e: string
          question_text: string
          question_type?: string
          time_override?: number | null
        }
        Update: {
          category?: string | null
          correct_answer?: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          lob?: string[] | null
          option_a?: string
          option_b?: string
          option_c?: string
          option_d?: string
          option_e?: string
          question_text?: string
          question_type?: string
          time_override?: number | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "employee" | "quality"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin", "employee", "quality"],
    },
  },
} as const
