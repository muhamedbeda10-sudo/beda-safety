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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      app_updates: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          is_published: boolean
          released_on: string
          title: string
        }
        Insert: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_published?: boolean
          released_on?: string
          title: string
        }
        Update: {
          body?: string
          created_by?: string | null
          is_published?: boolean
          released_on?: string
          title?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          at: string
          created_at: string
          details: Json | null
          entity: string
          entity_id: string | null
          id: string
          user_id: string | null
        }
        Insert: {
          action: string
          at?: string
          created_at?: string
          details?: Json | null
          entity: string
          entity_id?: string | null
          id?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          at?: string
          created_at?: string
          details?: Json | null
          entity?: string
          entity_id?: string | null
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      checklist_items: {
        Row: {
          created_at: string
          equipment_type_id: string
          id: string
          is_active: boolean
          item_text: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          equipment_type_id: string
          id?: string
          is_active?: boolean
          item_text: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          equipment_type_id?: string
          id?: string
          is_active?: boolean
          item_text?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "checklist_items_equipment_type_id_fkey"
            columns: ["equipment_type_id"]
            isOneToOne: false
            referencedRelation: "equipment_types"
            referencedColumns: ["id"]
          },
        ]
      }
      employees: {
        Row: {
          created_at: string
          department: string
          emp_code: string | null
          factory: string
          id: string
          is_active: boolean
          job_title: string
          name: string
          note: string
          size_jeans: string
          size_shirt: string
          size_shoe: string
          size_trouser: string
        }
        Insert: {
          created_at?: string
          department: string
          emp_code?: string | null
          factory?: string
          id?: string
          is_active?: boolean
          job_title?: string
          name: string
          note?: string
          size_jeans?: string
          size_shirt?: string
          size_shoe?: string
          size_trouser?: string
        }
        Update: {
          created_at?: string
          department?: string
          emp_code?: string | null
          factory?: string
          id?: string
          is_active?: boolean
          job_title?: string
          name?: string
          note?: string
          size_jeans?: string
          size_shirt?: string
          size_shoe?: string
          size_trouser?: string
        }
        Relationships: []
      }
      equipment: {
        Row: {
          area: string
          capacity: string
          category: string
          created_at: string
          equipment_type_id: string
          ext_type: string
          frequency: string
          id: string
          inspection_mode: string
          is_active: boolean
          location: string
          manufacture_year: string
          model: string
          name: string
          next_due_date: string
          out_of_service_at: string | null
          out_of_service_reason: string | null
          qr_code: string
          schedule_monthdays: number[] | null
          interval_days: number | null
          schedule_weekday: number | null
          serial_no: string
          tag_number: string
        }
        Insert: {
          area?: string
          schedule_monthdays?: number[] | null
          interval_days?: number | null
          schedule_weekday?: number | null
          capacity?: string
          category?: string
          ext_type?: string
          manufacture_year?: string
          model?: string
          serial_no?: string
          created_at?: string
          equipment_type_id: string
          frequency: string
          id?: string
          inspection_mode?: string
          is_active?: boolean
          location: string
          name?: string
          next_due_date: string
          qr_code: string
          tag_number: string
        }
        Update: {
          area?: string
          schedule_monthdays?: number[] | null
          interval_days?: number | null
          schedule_weekday?: number | null
          capacity?: string
          category?: string
          ext_type?: string
          manufacture_year?: string
          model?: string
          serial_no?: string
          created_at?: string
          equipment_type_id?: string
          frequency?: string
          id?: string
          inspection_mode?: string
          is_active?: boolean
          location?: string
          name?: string
          next_due_date?: string
          qr_code?: string
          tag_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_equipment_type_id_fkey"
            columns: ["equipment_type_id"]
            isOneToOne: false
            referencedRelation: "equipment_types"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_checklist_items: {
        Row: {
          created_at: string
          equipment_id: string
          id: string
          is_active: boolean
          item_text: string
          sort_order: number
          kind: string
          unit: string
          min_value: number | null
          max_value: number | null
        }
        Insert: {
          created_at?: string
          equipment_id: string
          id?: string
          is_active?: boolean
          item_text: string
          sort_order?: number
          kind?: string
          unit?: string
          min_value?: number | null
          max_value?: number | null
        }
        Update: {
          created_at?: string
          equipment_id?: string
          id?: string
          is_active?: boolean
          item_text?: string
          sort_order?: number
          kind?: string
          unit?: string
          min_value?: number | null
          max_value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "equipment_checklist_items_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_types: {
        Row: {
          created_at: string
          default_frequency: string
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          created_at?: string
          default_frequency: string
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string
          default_frequency?: string
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      waste_companies: {
        Row: {
          id: string
          created_at: string
          updated_at: string
          created_by: string | null
          updated_by: string | null
          name: string
          is_carrier: boolean
          is_receiver: boolean
          licence_no: string
          licence_expires_on: string | null
          note: string
          is_active: boolean
        }
        Insert: {
          id?: string
          created_at?: string
          updated_at?: string
          created_by?: string | null
          updated_by?: string | null
          name: string
          is_carrier?: boolean
          is_receiver?: boolean
          licence_no?: string
          licence_expires_on?: string | null
          note?: string
          is_active?: boolean
        }
        Update: {
          id?: string
          created_at?: string
          updated_at?: string
          created_by?: string | null
          updated_by?: string | null
          name?: string
          is_carrier?: boolean
          is_receiver?: boolean
          licence_no?: string
          licence_expires_on?: string | null
          note?: string
          is_active?: boolean
        }
        Relationships: []
      }
      waste_papers: {
        Row: {
          id: string
          created_at: string
          updated_at: string
          created_by: string
          updated_by: string
          form_id: string | null
          company_id: string
          other_company_id: string | null
          title: string
          expires_on: string | null
          note: string
          is_active: boolean
        }
        Insert: never
        Update: never
        Relationships: [
          {
            foreignKeyName: 'waste_papers_company_id_fkey'
            columns: ['company_id']
            isOneToOne: false
            referencedRelation: 'waste_companies'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'waste_papers_other_company_id_fkey'
            columns: ['other_company_id']
            isOneToOne: false
            referencedRelation: 'waste_companies'
            referencedColumns: ['id']
          },
        ]
      }
      waste_paper_versions: {
        Row: {
          id: string
          paper_id: string
          version_no: number
          file_path: string
          file_name: string
          expires_on: string | null
          uploaded_at: string
          uploaded_by: string
        }
        Insert: never
        Update: never
        Relationships: [
          {
            foreignKeyName: 'waste_paper_versions_paper_id_fkey'
            columns: ['paper_id']
            isOneToOne: false
            referencedRelation: 'waste_papers'
            referencedColumns: ['id']
          },
        ]
      }
      waste_pickups: {
        Row: {
          id: string
          form_id: string | null
          created_at: string
          updated_at: string
          created_by: string
          updated_by: string
          pickup_year: number
          seq: number
          pickup_no: string
          picked_on: string
          factory: string
          carrier_id: string
          receiver_id: string | null
          vehicle_no: string
          driver_name: string
          manifest_no: string
          note: string
          licence_reason: string
          signed_forms: string[]
          cancelled_at: string | null
          cancelled_by: string | null
          cancel_reason: string
        }
        Insert: {
          id: string
          created_at?: string
          updated_at?: string
          created_by: string
          updated_by: string
          pickup_year: number
          seq: number
          pickup_no: string
          picked_on: string
          factory: string
          carrier_id: string
          receiver_id?: string | null
          vehicle_no?: string
          driver_name?: string
          manifest_no?: string
          note?: string
          licence_reason?: string
          signed_forms?: string[]
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancel_reason?: string
        }
        Update: {
          id?: string
          created_at?: string
          updated_at?: string
          created_by?: string
          updated_by?: string
          pickup_year?: number
          seq?: number
          pickup_no?: string
          picked_on?: string
          factory?: string
          carrier_id?: string
          receiver_id?: string | null
          vehicle_no?: string
          driver_name?: string
          manifest_no?: string
          note?: string
          licence_reason?: string
          signed_forms?: string[]
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancel_reason?: string
        }
        Relationships: [
          {
            foreignKeyName: 'waste_pickups_carrier_id_fkey'
            columns: ['carrier_id']
            isOneToOne: false
            referencedRelation: 'waste_companies'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'waste_pickups_receiver_id_fkey'
            columns: ['receiver_id']
            isOneToOne: false
            referencedRelation: 'waste_companies'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'waste_pickups_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      waste_pickup_lines: {
        Row: {
          pickup_id: string
          waste_type: string
          quantity: number
          unit: string
        }
        Insert: {
          pickup_id: string
          waste_type: string
          quantity: number
          unit: string
        }
        Update: {
          pickup_id?: string
          waste_type?: string
          quantity?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: 'waste_pickup_lines_pickup_id_fkey'
            columns: ['pickup_id']
            isOneToOne: false
            referencedRelation: 'waste_pickups'
            referencedColumns: ['id']
          },
        ]
      }
      work_permits: {
        Row: {
          id: string
          created_at: string
          updated_at: string
          created_by: string | null
          updated_by: string | null
          permit_year: number
          seq: number
          permit_no: string
          issued_on: string
          permit_types: string[]
          factory: string
          location: string
          work_description: string
          contractor: string
          performer: string
          workers_count: number | null
          issuer: string
          valid_from: string
          valid_to: string
          precautions: string
          status: string
          closed_at: string | null
          closed_by: string | null
          close_note: string
        }
        Insert: {
          id?: string
          created_at?: string
          updated_at?: string
          created_by?: string | null
          updated_by?: string | null
          permit_year?: number
          seq?: number
          permit_no?: string
          issued_on?: string
          permit_types?: string[]
          factory?: string
          location?: string
          work_description: string
          contractor?: string
          performer?: string
          workers_count?: number | null
          issuer?: string
          valid_from: string
          valid_to: string
          precautions?: string
          status?: string
          closed_at?: string | null
          closed_by?: string | null
          close_note?: string
        }
        Update: {
          id?: string
          created_at?: string
          updated_at?: string
          created_by?: string | null
          updated_by?: string | null
          permit_year?: number
          seq?: number
          permit_no?: string
          issued_on?: string
          permit_types?: string[]
          factory?: string
          location?: string
          work_description?: string
          contractor?: string
          performer?: string
          workers_count?: number | null
          issuer?: string
          valid_from?: string
          valid_to?: string
          precautions?: string
          status?: string
          closed_at?: string | null
          closed_by?: string | null
          close_note?: string
        }
        Relationships: []
      }
      holidays: {
        Row: {
          created_at: string
          holiday_date: string | null
          id: string
          kind: string
          name: string
          weekday: number | null
        }
        Insert: {
          created_at?: string
          holiday_date?: string | null
          id?: string
          kind: string
          name?: string
          weekday?: number | null
        }
        Update: {
          created_at?: string
          holiday_date?: string | null
          id?: string
          kind?: string
          name?: string
          weekday?: number | null
        }
        Relationships: []
      }
      inspection_answers: {
        Row: {
          checklist_item_id: string | null
          created_at: string
          equipment_checklist_item_id: string | null
          id: string
          inspection_id: string
          item_text_snapshot: string
          note: string | null
          photo_url: string | null
          result: string
          value: string | null
        }
        Insert: {
          checklist_item_id?: string | null
          created_at?: string
          equipment_checklist_item_id?: string | null
          id?: string
          inspection_id: string
          item_text_snapshot: string
          note?: string | null
          photo_url?: string | null
          result: string
          value?: string | null
        }
        Update: {
          checklist_item_id?: string | null
          created_at?: string
          equipment_checklist_item_id?: string | null
          id?: string
          inspection_id?: string
          item_text_snapshot?: string
          note?: string | null
          photo_url?: string | null
          result?: string
          value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inspection_answers_checklist_item_id_fkey"
            columns: ["checklist_item_id"]
            isOneToOne: false
            referencedRelation: "checklist_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_answers_equipment_checklist_item_id_fkey"
            columns: ["equipment_checklist_item_id"]
            isOneToOne: false
            referencedRelation: "equipment_checklist_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_answers_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "inspections"
            referencedColumns: ["id"]
          },
        ]
      }
      inspections: {
        Row: {
          inspector_name: string
          created_at: string
          equipment_id: string
          id: string
          inspected_at: string
          inspector_id: string
          note: string | null
          overall_result: string
          photo_url: string | null
          returns_wire: boolean
        }
        Insert: {
          inspector_name?: string
          created_at?: string
          equipment_id: string
          id?: string
          inspected_at?: string
          inspector_id: string
          note?: string | null
          overall_result: string
          photo_url?: string | null
          returns_wire?: boolean
        }
        Update: {
          inspector_name?: string
          created_at?: string
          equipment_id?: string
          id?: string
          inspected_at?: string
          inspector_id?: string
          note?: string | null
          overall_result?: string
          photo_url?: string | null
          returns_wire?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "inspections_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_inspector_id_fkey"
            columns: ["inspector_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ppe_issue_lines: {
        Row: {
          created_at: string
          id: string
          issue_id: string
          ppe_variant_id: string
          qty: number
          returned_at: string | null
          status: string
          unit_price: number | null
        }
        Insert: {
          created_at?: string
          id?: string
          issue_id: string
          ppe_variant_id: string
          qty: number
          returned_at?: string | null
          status?: string
          unit_price?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          issue_id?: string
          ppe_variant_id?: string
          qty?: number
          returned_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ppe_issue_lines_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "ppe_issues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ppe_issue_lines_ppe_variant_id_fkey"
            columns: ["ppe_variant_id"]
            isOneToOne: false
            referencedRelation: "ppe_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ppe_issue_lines_ppe_variant_id_fkey"
            columns: ["ppe_variant_id"]
            isOneToOne: false
            referencedRelation: "v_stock_levels"
            referencedColumns: ["variant_id"]
          },
        ]
      }
      ppe_requests: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          department: string
          doc_no: number
          done_at: string | null
          done_by: string | null
          employee_id: string | null
          factory: string
          id: string
          issue_id: string | null
          note: string | null
          production_order: string
          reject_reason: string | null
          requested_at: string
          requested_by: string
          status: string
          target_kind: string
        }
        Insert: never
        Update: {
          department?: string
          employee_id?: string | null
          factory?: string
          note?: string | null
          production_order?: string
          target_kind?: string
        }
        Relationships: []
      }
      ppe_request_lines: {
        Row: {
          created_at: string
          id: string
          note: string | null
          operation_no: string
          ppe_variant_id: string
          qty: number
          request_id: string
        }
        Insert: {
          id?: string
          note?: string | null
          operation_no?: string
          ppe_variant_id: string
          qty: number
          request_id: string
        }
        Update: never
        Relationships: []
      }
      ppe_issues: {
        Row: {
          created_at: string
          department: string
          employee_id: string
          factory: string
          id: string
          issued_at: string
          issued_by: string
          note: string | null
        }
        Insert: {
          created_at?: string
          department?: string
          employee_id: string
          factory?: string
          id?: string
          issued_at?: string
          issued_by: string
          note?: string | null
        }
        Update: {
          created_at?: string
          department?: string
          employee_id?: string
          factory?: string
          id?: string
          issued_at?: string
          issued_by?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ppe_issues_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ppe_issues_issued_by_fkey"
            columns: ["issued_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ppe_items: {
        Row: {
          category: string | null
          created_at: string
          id: string
          is_active: boolean
          is_returnable: boolean
          name: string
          unit: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          is_returnable?: boolean
          name: string
          unit?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          is_returnable?: boolean
          name?: string
          unit?: string
        }
        Relationships: []
      }
      ppe_variants: {
        Row: {
          created_at: string
          id: string
          min_stock: number
          ppe_item_id: string
          size_label: string
          sku: string
          type_name: string
          unit_price: number
        }
        Insert: {
          created_at?: string
          id?: string
          min_stock?: number
          ppe_item_id: string
          size_label: string
          sku: string
          type_name?: string
          unit_price?: number
        }
        Update: {
          created_at?: string
          id?: string
          min_stock?: number
          ppe_item_id?: string
          size_label?: string
          sku?: string
          type_name?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "ppe_variants_ppe_item_id_fkey"
            columns: ["ppe_item_id"]
            isOneToOne: false
            referencedRelation: "ppe_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ppe_variants_ppe_item_id_fkey"
            columns: ["ppe_item_id"]
            isOneToOne: false
            referencedRelation: "v_stock_levels"
            referencedColumns: ["item_id"]
          },
        ]
      }
      profile_members: {
        Row: {
          created_at: string
          has_password: boolean
          id: string
          is_active: boolean
          name: string
          profile_id: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          has_password?: boolean
          id?: string
          is_active?: boolean
          name: string
          profile_id: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          has_password?: boolean
          id?: string
          is_active?: boolean
          name?: string
          profile_id?: string
          sort_order?: number
        }
        Relationships: []
      }
      profile_permissions: {
        Row: {
          granted_at: string
          granted_by: string | null
          permission: string
          profile_id: string
        }
        Insert: {
          granted_at?: string
          granted_by?: string | null
          permission: string
          profile_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          permission?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_permissions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          role: string
        }
        Insert: {
          created_at?: string
          id: string
          is_active?: boolean
          name: string
          role: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          role?: string
        }
        Relationships: []
      }
      risk_assessments: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          assessed_by: string | null
          assessed_on: string
          created_at: string
          doc_no: number
          id: string
          is_template: boolean
          location: string
          note: string | null
          project_name: string
          returned_at: string | null
          returned_by: string | null
          return_note: string | null
          submitted_at: string | null
          submitted_by: string | null
          written_by: string[]
          title: string
          title_ar: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          assessed_by?: string | null
          assessed_on?: string
          created_at?: string
          id?: string
          is_template?: boolean
          location?: string
          note?: string | null
          project_name?: string
          title: string
          title_ar?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          assessed_by?: string | null
          assessed_on?: string
          created_at?: string
          id?: string
          is_template?: boolean
          location?: string
          note?: string | null
          project_name?: string
          title?: string
          title_ar?: string
        }
        Relationships: []
      }
      hse_observations: {
        Row: {
          id: string
          created_at: string
          updated_at: string
          created_by: string | null
          updated_by: string | null
          observer_name: string
          obs_year: number
          seq: number
          report_no: string
          observed_on: string
          shift: string
          factory: string
          location: string
          description: string
          immediate_action: string
          corrective_action: string
          likelihood: number
          severity: number
          responsible: string
          due_date: string | null
          distribution: string[]
          status: string
          closed_on: string | null
          closed_by: string | null
          after_location: string
          after_description: string
          after_likelihood: number | null
          after_severity: number | null
          before_photos: string[]
          equipment_id: string | null
          after_photos: string[]
          risk_score: number
          risk_level: string
        }
        Insert: {
          id?: string
          created_at?: string
          updated_at?: string
          created_by?: string | null
          updated_by?: string | null
          observer_name?: string
          obs_year?: number
          seq?: number
          report_no?: string
          observed_on?: string
          shift?: string
          factory?: string
          location?: string
          description: string
          immediate_action?: string
          corrective_action?: string
          likelihood?: number
          severity?: number
          responsible?: string
          due_date?: string | null
          distribution?: string[]
          status?: string
          closed_on?: string | null
          closed_by?: string | null
          after_location?: string
          after_description?: string
          after_likelihood?: number | null
          after_severity?: number | null
          before_photos?: string[]
          equipment_id?: string | null
          after_photos?: string[]
        }
        Update: {
          id?: string
          created_at?: string
          updated_at?: string
          created_by?: string | null
          updated_by?: string | null
          observer_name?: string
          obs_year?: number
          seq?: number
          report_no?: string
          observed_on?: string
          shift?: string
          factory?: string
          location?: string
          description?: string
          immediate_action?: string
          corrective_action?: string
          likelihood?: number
          severity?: number
          responsible?: string
          due_date?: string | null
          distribution?: string[]
          status?: string
          closed_on?: string | null
          closed_by?: string | null
          after_location?: string
          after_description?: string
          after_likelihood?: number | null
          after_severity?: number | null
          before_photos?: string[]
          equipment_id?: string | null
          after_photos?: string[]
        }
        Relationships: []
      }
      risk_assessment_sections: {
        Row: {
          assessment_id: string
          created_at: string
          id: string
          ref_no: string
          sort_order: number
          title: string
          title_ar: string
          is_enabled: boolean
        }
        Insert: {
          assessment_id: string
          created_at?: string
          id?: string
          ref_no?: string
          sort_order?: number
          title?: string
          title_ar?: string
          is_enabled?: boolean
        }
        Update: {
          assessment_id?: string
          created_at?: string
          id?: string
          ref_no?: string
          sort_order?: number
          title?: string
          title_ar?: string
          is_enabled?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "risk_assessment_sections_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "risk_assessments"
            referencedColumns: ["id"]
          },
        ]
      }
      risk_assessment_rows: {
        Row: {
          assessment_id: string
          section_id: string | null
          controls: string[]
          controls_ar: string[]
          control_types: string[]
          created_at: string
          effect: string
          effect_ar: string
          is_enabled: boolean
          hazard: string
          hazard_ar: string
          id: string
          initial_l: number
          initial_r: number
          initial_s: number
          ref_no: string
          residual_l: number
          residual_r: number
          residual_s: number
          risk: string
          risk_category: string[]
          risk_ar: string
          sort_order: number
          task: string
          task_ar: string
        }
        Insert: {
          assessment_id: string
          section_id?: string | null
          controls?: string[]
          controls_ar?: string[]
          control_types?: string[]
          created_at?: string
          effect?: string
          effect_ar?: string
          is_enabled?: boolean
          hazard?: string
          hazard_ar?: string
          id?: string
          initial_l?: number
          initial_s?: number
          ref_no?: string
          residual_l?: number
          residual_s?: number
          risk?: string
          risk_category?: string[]
          risk_ar?: string
          sort_order?: number
          task?: string
          task_ar?: string
        }
        Update: {
          assessment_id?: string
          section_id?: string | null
          controls?: string[]
          controls_ar?: string[]
          control_types?: string[]
          created_at?: string
          effect?: string
          effect_ar?: string
          is_enabled?: boolean
          hazard?: string
          hazard_ar?: string
          id?: string
          initial_l?: number
          initial_s?: number
          ref_no?: string
          residual_l?: number
          residual_s?: number
          risk?: string
          risk_category?: string[]
          risk_ar?: string
          sort_order?: number
          task?: string
          task_ar?: string
        }
        Relationships: [
          {
            foreignKeyName: "risk_assessment_rows_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "risk_assessments"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          created_at: string
          done_by: string
          id: string
          moved_at: string
          movement_type: string
          note: string | null
          ppe_variant_id: string
          qty: number
          ref_id: string | null
          ref_type: string | null
        }
        Insert: {
          created_at?: string
          done_by: string
          id?: string
          moved_at?: string
          movement_type: string
          note?: string | null
          ppe_variant_id: string
          qty: number
          ref_id?: string | null
          ref_type?: string | null
        }
        Update: {
          created_at?: string
          done_by?: string
          id?: string
          moved_at?: string
          movement_type?: string
          note?: string | null
          ppe_variant_id?: string
          qty?: number
          ref_id?: string | null
          ref_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_done_by_fkey"
            columns: ["done_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_ppe_variant_id_fkey"
            columns: ["ppe_variant_id"]
            isOneToOne: false
            referencedRelation: "ppe_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_ppe_variant_id_fkey"
            columns: ["ppe_variant_id"]
            isOneToOne: false
            referencedRelation: "v_stock_levels"
            referencedColumns: ["variant_id"]
          },
        ]
      }
    }
    Views: {
      v_ppe_issue_log: {
        Row: {
          category: string | null
          department: string | null
          emp_code: string | null
          employee_id: string | null
          employee_name: string | null
          factory: string | null
          is_returnable: boolean | null
          issue_id: string | null
          issued_at: string | null
          issued_by_name: string | null
          item_id: string | null
          item_name: string | null
          line_id: string | null
          qty: number | null
          line_cost: number | null
          price_is_current: boolean | null
          size_label: string | null
          status: string | null
          type_name: string | null
          unit_price: number | null
          variant_id: string | null
          is_bulk: boolean | null
        }
        Relationships: []
      }
      v_stock_levels: {
        Row: {
          available_qty: number | null
          below_min: boolean | null
          category: string | null
          current_qty: number | null
          is_returnable: boolean | null
          item_active: boolean | null
          item_id: string | null
          item_name: string | null
          min_stock: number | null
          reserved_qty: number | null
          size_label: string | null
          sku: string | null
          type_name: string | null
          unit: string | null
          unit_price: number | null
          variant_id: string | null
        }
        Relationships: []
      }
      v_ppe_request_lines: {
        Row: {
          approved_at: string | null
          category: string | null
          department: string | null
          doc_no: number | null
          done_at: string | null
          employee_id: string | null
          employee_name: string | null
          factory: string | null
          item_id: string | null
          item_name: string | null
          line_cost: number | null
          line_id: string | null
          qty: number | null
          reject_reason: string | null
          request_id: string | null
          request_note: string | null
          requested_at: string | null
          requested_by_name: string | null
          size_label: string | null
          status: string | null
          type_name: string | null
          unit_price: number | null
          variant_id: string | null
          target_kind: string | null
          production_order: string | null
          target_name: string | null
          unit: string | null
          operation_no: string | null
          line_note: string | null
          approved_by_name: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      fn_copy_risk_assessment: {
        Args: {
          p_source: string
          p_title?: string | null
          p_project_name?: string | null
          p_location?: string | null
        }
        Returns: string
      }
      fn_save_waste_pickup: {
        Args: { p_id: string; p_seen: string | null; p_pickup: Json }
        Returns: string
      }
      fn_save_waste_paper: {
        Args: { p_id: string; p_seen: string | null; p_paper: Json }
        Returns: string
      }
      fn_cancel_waste_pickup: {
        Args: { p_id: string; p_seen: string; p_reason: string }
        Returns: undefined
      }
      fn_submit_risk_assessment: { Args: { p_id: string }; Returns: undefined }
      fn_approve_risk_assessment: {
        Args: { p_id: string; p_submitted_at: string }
        Returns: undefined
      }
      fn_return_risk_assessment: {
        Args: { p_id: string; p_submitted_at: string; p_note: string }
        Returns: undefined
      }
      fn_current_role: { Args: never; Returns: string }
      fn_can: { Args: { p_permission: string }; Returns: boolean }
      fn_is_admin: { Args: never; Returns: boolean }
      fn_is_owner: { Args: never; Returns: boolean }
      fn_delete_equipment: { Args: { p_equipment_id: string }; Returns: undefined }
      fn_delete_inspection: { Args: { p_inspection_id: string }; Returns: undefined }
      fn_update_inspection: {
        Args: { p_inspection_id: string; p_note?: string; p_result?: string }
        Returns: undefined
      }
      fn_set_member_password: {
        Args: { p_member_id: string; p_password: string | null }
        Returns: undefined
      }
      fn_update_my_name: { Args: { p_name: string }; Returns: undefined }
      fn_raise_ppe_request: {
        Args: {
          p_lines: Json
          p_target_kind?: string
          p_employee_id?: string | null
          p_department?: string
          p_factory?: string
          p_production_order?: string
          p_note?: string
        }
        Returns: string
      }
      fn_approve_ppe_request: { Args: { p_request_id: string }; Returns: undefined }
      fn_complete_ppe_request: { Args: { p_request_id: string }; Returns: string }
      fn_close_ppe_request: {
        Args: { p_request_id: string; p_reason?: string }
        Returns: undefined
      }
      fn_issue_ppe: {
        Args: { p_employee_id: string; p_lines: Json; p_note?: string }
        Returns: string
      }
      fn_return_ppe_line: {
        Args: { p_line_id: string; p_status: string }
        Returns: undefined
      }
      fn_submit_equipment_inspection: {
        Args: {
          p_answers?: Json
          p_equipment_id: string
          p_inspector_name?: string
          p_note?: string
          p_photo_url?: string
          p_result?: string
        }
        Returns: string
      }
      fn_submit_inspection_once: {
        Args: {
          p_answers?: Json
          p_equipment_id: string
          p_inspector_name?: string
          p_note?: string
          p_photo_url?: string
          p_request_id: string
          p_result?: string
        }
        Returns: string
      }
      fn_submit_inspection: {
        Args: { p_answers: Json; p_equipment_id: string; p_note?: string }
        Returns: string
      }
      fn_submit_simple_inspection: {
        Args: {
          p_equipment_id: string
          p_result: string
          p_note?: string
          p_photo_url?: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
