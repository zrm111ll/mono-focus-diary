package com.mono.focusdiary.data

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Dao
interface MonoDao {
    @Query("SELECT * FROM focus_sessions WHERE dateEpochDay = :epochDay ORDER BY startTimeMillis ASC")
    fun observeFocusForDay(epochDay: Long): Flow<List<FocusSessionEntity>>

    @Query("SELECT * FROM focus_sessions WHERE dateEpochDay BETWEEN :startDay AND :endDay ORDER BY dateEpochDay ASC, startTimeMillis ASC")
    fun observeFocusInRange(startDay: Long, endDay: Long): Flow<List<FocusSessionEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertFocus(session: FocusSessionEntity): Long

    @Update
    suspend fun updateFocus(session: FocusSessionEntity)

    @Delete
    suspend fun deleteFocus(session: FocusSessionEntity)

    @Query("SELECT * FROM journal_entries WHERE dateEpochDay = :epochDay ORDER BY createdAtMillis DESC")
    fun observeJournalsForDay(epochDay: Long): Flow<List<JournalEntryEntity>>

    @Query("SELECT * FROM journal_entries WHERE dateEpochDay BETWEEN :startDay AND :endDay ORDER BY dateEpochDay ASC, createdAtMillis ASC")
    fun observeJournalsInRange(startDay: Long, endDay: Long): Flow<List<JournalEntryEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertJournal(entry: JournalEntryEntity): Long

    @Update
    suspend fun updateJournal(entry: JournalEntryEntity)

    @Delete
    suspend fun deleteJournal(entry: JournalEntryEntity)
}
